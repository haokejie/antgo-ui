package tree

import (
	"bytes"
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestScrollRefPreservesKeysAndPixelArguments(t *testing.T) {
	for _, test := range []struct {
		value    any
		expected string
	}{
		{ScrollOptions{Key: key.String("target"), Align: "top"}, `{"align":"top","key":"target"}`},
		{ScrollOptions{Key: key.Int(0)}, `{"key":0}`},
		{3.5, `3.5`},
		{nil, `null`},
	} {
		raw, err := NewRef("tree").ScrollTo(test.value).JSON(t.Context())
		if err != nil {
			t.Fatal(err)
		}
		var command struct {
			Data json.RawMessage `json:"data"`
		}
		if err = json.Unmarshal(raw, &command); err != nil {
			t.Fatal(err)
		}
		var actual, expected any
		if err = json.Unmarshal(command.Data, &actual); err != nil {
			t.Fatal(err)
		}
		if err = json.Unmarshal([]byte(test.expected), &expected); err != nil {
			t.Fatal(err)
		}
		a, _ := json.Marshal(actual)
		e, _ := json.Marshal(expected)
		if !bytes.Equal(a, e) {
			t.Fatalf("scroll argument changed: %s / %s", a, e)
		}
	}
	index := 1
	if _, err := NewRef("tree").ScrollTo(ScrollOptions{Key: "a", Index: &index}).JSON(t.Context()); err == nil {
		t.Fatal("mixed scroll branches accepted")
	}
}

func TestDataChildrenInheritAndExplicitEmptyOverrides(t *testing.T) {
	for _, override := range []bool{false, true} {
		n := Node{Data: json.RawMessage(`{"nodeId":"root","label":"Root","nodes":[{"nodeId":"child","label":"Child","disabled":true}]}`)}
		if override {
			n.Children = []Node{}
		}
		p, err := cloneProps(Props[string]{FieldNames: FieldNames{Title: "label", Key: "nodeId", Children: "nodes"}, TreeData: []Node{n}})
		if err != nil {
			t.Fatal(err)
		}
		_, nodes, roots, err := prepareNodes(t.Context(), p, protocol.TreeFieldNames{Title: "label", Key: "nodeId", Children: "nodes"}, content.Node{}, content.Node{})
		if err != nil {
			t.Fatal(err)
		}
		if len(roots) != 1 || nodes[0].ChildrenKind != "array" {
			t.Fatal("hierarchy presence lost")
		}
		if _, ok := nodes[0].Data.Object.Fields["nodes"]; ok {
			t.Fatal("children duplicated into parent wire data")
		}
		if override {
			if len(nodes) != 1 || len(nodes[0].Children) != 0 {
				t.Fatal("explicit empty children did not override Data")
			}
		} else {
			if len(nodes) != 2 || len(nodes[0].Children) != 1 || !bytes.Equal(nodes[1].Data.Object.Fields["disabled"].Scalar, []byte("true")) {
				t.Fatal("inherited child flags were overwritten")
			}
		}
	}
}

func TestCheckedSourceUsesDeclaredPresence(t *testing.T) {
	ctx := render.WithScope(t.Context(), render.NewScope())
	source, err := checkedSource(ctx, Props[string]{CheckedKeys: []string{"a"}, BindChecked: state.Binding[[]string]{}})
	if err != nil || !source.Controlled || source.Binding != nil {
		t.Fatal("zero binding hid declared keys", err)
	}
	model := state.New("presence-checked", []string{"a"})
	source, err = checkedSource(ctx, Props[string]{CheckedKeys: option.Value[[]string]{}, BindChecked: state.Bind(model)})
	if err != nil || source.Binding == nil || !source.Controlled {
		t.Fatal("unset option blocked binding", err)
	}
	source, err = checkedSource(ctx, Props[string]{CheckedKeys: option.Value[CheckedKeys[string]]{}, DefaultCheckedKeys: option.Some([]string{"a"})})
	if err != nil || source.Controlled || !bytes.Equal(source.DefaultValue, []byte(`["a"]`)) {
		t.Fatal("unset strict option blocked default", err)
	}
}

func TestGojaDataAndLayoutPreserveNativeValues(t *testing.T) {
	data, err := encodeData(t.Context(), []json.RawMessage{json.RawMessage(`{"title":"A\ud800B","__proto__":{"polluted":true},"zero":0}`)})
	if err != nil {
		t.Fatal(err)
	}
	if len(data) != 1 || data[0].Object == nil || !bytes.Contains(data[0].Object.Fields["title"].Scalar, []byte(`\ud800`)) {
		t.Fatal("native UTF-16 data was lost")
	}
	if _, ok := data[0].Object.Fields["__proto__"]; !ok {
		t.Fatal("own __proto__ data was lost")
	}
	p, err := cloneProps(Props[string]{TreeData: []Node{{Key: "root", Title: content.Text("Root"), Children: []Node{{Key: "a", Title: content.Text("A")}, {Key: "b", Title: content.Text("B")}}}}})
	if err != nil {
		t.Fatal(err)
	}
	fields := protocol.TreeFieldNames{Title: "title", Key: "key", Children: "children"}
	_, nodes, roots, err := prepareNodes(t.Context(), p, fields, content.Node{}, content.Node{})
	if err != nil {
		t.Fatal(err)
	}
	item := protocol.Codec{Kind: "string"}
	array := protocol.Codec{Kind: "array", Items: &item}
	sources := []protocol.TreeKeySource{}
	for _, kind := range []string{"expanded", "selected", "checked", "loaded"} {
		source := protocol.TreeKeySource{Kind: kind, Codec: array}
		if kind == "checked" {
			source.DefaultValue = json.RawMessage(`["a"]`)
		}
		sources = append(sources, source)
	}
	wire := protocol.TreeConfig{Nodes: nodes, Roots: roots, FieldNames: fields, KeyCodec: item, Sources: sources, Checkable: true, Selectable: true, DefaultExpandAll: true, DefaultExpandParent: true, LeafIcon: "none", IconKind: "none", SwitcherKind: "default", ExpandAction: "none", Semantics: []protocol.SemanticState{{Key: "normal", Styles: []protocol.SemanticStyle{}}}, ListStyle: protocol.SemanticStyle{Properties: map[string]string{}}}
	plan, err := evaluate(t.Context(), map[string]any{"id": "bridge-root", "config": wire, "itemHeight": 24})
	if err != nil {
		t.Fatal(err)
	}
	if len(plan.All) != 3 || len(plan.Rows) != 3 || !plan.All[0].HalfChecked || !plan.All[1].Checked || plan.All[2].Checked {
		t.Fatalf("native cascade/layout was lost: %+v", plan.All)
	}
	if plan.All[0].Key.Kind != "string" || !bytes.Equal(plan.All[0].Key.Scalar, []byte(`"root"`)) || !strings.Contains(plan.CSS, "pointer-events:none") {
		t.Fatal("Go DTO or shared CSS was lost")
	}
}

func TestPreparedTreeFreezesDataAndRendersEachSourceOnce(t *testing.T) {
	data := map[string]any{"business": "before", "zero": 0, "nullable": nil}
	calls := 0
	goTitle := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		return input.New(input.Props{ID: "source-input", DefaultValue: option.Some("draft")}).Render(ctx, w)
	}))
	children := []Node{{Key: "child", Title: goTitle, Data: data}}
	component := New(Props[string]{ID: "frozen-tree", TreeData: []Node{{Key: "root", Title: content.Text("Root"), Children: children}}, Checkable: true, Styles: semantic.Styles{"itemTitle": {"color": "rgb(90, 60, 130)"}}})
	data["business"] = "after"
	children[0].Key = "changed"
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		t.Fatal(err)
	}
	var body, head, scripts bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	if err = page.Head().Render(t.Context(), &head); err != nil {
		t.Fatal(err)
	}
	if err = page.Scripts().Render(t.Context(), &scripts); err != nil {
		t.Fatal(err)
	}
	if calls != 1 || strings.Count(body.String(), `id="source-input"`) != 1 {
		t.Fatalf("Go source rendered %d times", calls)
	}
	if !strings.Contains(body.String(), `data-antgo-tree-sources="frozen-tree-root"`) {
		t.Fatal("collapsed source bank missing")
	}
	for _, part := range []string{"holder", "filler", "inner"} {
		match := regexp.MustCompile(`<div[^>]*data-antgo-tree-` + part + `="frozen-tree-root"[^>]*>`).FindString(body.String())
		if !strings.Contains(match, `data-antgo-tree-owner="frozen-tree-root"`) {
			t.Fatalf("%s omitted its mounted controller owner", part)
		}
	}
	match := regexp.MustCompile(`data-antgo-component="tree"[^>]*data-antgo-props="([^"]+)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("Tree descriptor missing")
	}
	var config struct {
		Nodes []struct {
			Data struct {
				Object struct {
					Fields map[string]json.RawMessage `json:"fields"`
				} `json:"object"`
			} `json:"data"`
		} `json:"nodes"`
	}
	if err = json.Unmarshal([]byte(html.UnescapeString(match[1])), &config); err != nil {
		t.Fatal(err)
	}
	if len(config.Nodes) != 2 {
		t.Fatal("source records lost")
	}
	fields := config.Nodes[1].Data.Object.Fields
	if !bytes.Contains(fields["key"], []byte(`"child"`)) || !bytes.Contains(fields["business"], []byte(`"before"`)) {
		t.Fatal("New retained caller-owned data", string(match[1]))
	}
	if !strings.Contains(head.String(), "rgb(90, 60, 130)") || !strings.Contains(head.String(), "pointer-events:none") {
		t.Fatal("shared SSR layout or semantic CSS lost")
	}
	if !strings.Contains(scripts.String(), `"tree"`) || !strings.Contains(scripts.String(), `"input"`) {
		t.Fatal("prepared page omitted Tree or Go source resources")
	}
}

func TestTreeFieldNamesAndInitialHalfCheckUseNativeState(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	component := New(Props[string]{ID: "mapped", Checkable: true, DefaultExpandAll: true, DefaultCheckedKeys: option.Some([]string{"a"}), FieldNames: FieldNames{Title: "label", Key: "nodeId", Children: "nodes"}, TreeData: []Node{{Data: map[string]any{"nodeId": "root", "label": "Projects"}, Children: []Node{{Data: map[string]any{"nodeId": "a", "label": "Alpha"}}, {Data: map[string]any{"nodeId": "b", "label": "Beta"}}}}}})
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body.String(), `aria-checked="mixed"`) || !strings.Contains(body.String(), ">Projects</span>") || !strings.Contains(body.String(), ">Alpha</span>") {
		t.Fatal("field mapping or native cascade state was lost")
	}
}
