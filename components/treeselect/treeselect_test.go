package treeselect

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"html"
	"io"
	"regexp"
	"slices"
	"strings"
	"testing"
)

func testRender(t *testing.T, component templ.Component) (string, *render.Scope, error) {
	t.Helper()
	scope := render.NewScope()
	ctx := render.WithScope(t.Context(), scope)
	ctx, _, e := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	var body bytes.Buffer
	e = component.Render(ctx, &body)
	return body.String(), scope, e
}
func testConfig(t *testing.T, body, component string) map[string]json.RawMessage {
	t.Helper()
	match := regexp.MustCompile(`<(?:template|div)[^>]*data-antgo-component="` + component + `"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(body)
	if len(match) != 2 {
		t.Fatalf("missing %s configuration", component)
	}
	var out map[string]json.RawMessage
	if e := json.Unmarshal([]byte(html.UnescapeString(match[1])), &out); e != nil {
		t.Fatal(e)
	}
	return out
}
func testNodes() []Node {
	return []Node{{Value: "root", Key: 1, Title: content.Text("Root"), Children: []Node{{Value: "a", Key: 2, Title: content.Text("Alpha")}, {Value: "b", Key: 3, Title: content.Text("Beta")}}}}
}
func TestPopupContainerInheritsProviderUnlessOverridden(t *testing.T) {
	for _, tc := range []struct{ name, local, want string }{
		{"inherited", "", "shared-host"},
		{"local", "tree-host", "tree-host"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			tree := New(Props[*string]{ID: "project-tree", TreeData: testNodes(), PopupContainer: tc.local})
			body, _, err := testRender(t, config.Provider(config.Props{PopupContainer: "shared-host"}, tree))
			if err != nil {
				t.Fatal(err)
			}
			var received string
			if err := json.Unmarshal(testConfig(t, body, "selectbox")["popupContainer"], &received); err != nil {
				t.Fatal(err)
			}
			if received != tc.want {
				t.Fatalf("popupContainer = %q, want %q", received, tc.want)
			}
		})
	}
}

func TestSSRSelectionUsesActualSelectAndTreeWithOneValueOwner(t *testing.T) {
	for _, tc := range []struct {
		name string
		body templ.Component
	}{
		{"single", New(Props[string]{ID: "single", Bind: state.Bind(state.New("single-value", "a")), TreeData: testNodes()})},
		{"multiple", New(Props[[]string]{ID: "multiple", Bind: state.Bind(state.New("multiple-value", []string{"a", "b"})), Multiple: true, TreeData: testNodes()})},
	} {
		t.Run(tc.name, func(t *testing.T) {
			body, scope, e := testRender(t, tc.body)
			if e != nil {
				t.Fatal(e)
			}
			c := testConfig(t, body, "treeselect")
			if _, ok := c["binding"]; !ok || len(scope.Models()) != 1 {
				t.Fatalf("value owner missing or duplicated: config=%s models=%d", c["binding"], len(scope.Models()))
			}
			child := testConfig(t, body, "selectbox")
			if string(child["options"]) != "[]" {
				t.Fatalf("fabricated ordinary Select options: %s", child["options"])
			}
			if _, ok := child["binding"]; ok {
				t.Fatal("BaseSelect created a second selected-value owner")
			}
			actualTree := testConfig(t, body, "tree")
			if _, ok := actualTree["parent"]; !ok || !slices.Contains(scope.Resources(), "tree") || !slices.Contains(scope.Resources(), "selectbox") {
				t.Fatal("actual Tree/BaseSelect parent bridge missing")
			}
		})
	}
}
func TestSSRValuePresenceAndIndependentKeyCodec(t *testing.T) {
	for _, tc := range []struct {
		name  string
		value option.Value[[]string]
		want  string
	}{
		{"absent", option.Value[[]string]{}, ""},
		{"null", option.Null[[]string](), "null"},
		{"empty", option.Some([]string{}), "[]"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			body, _, e := testRender(t, New(Props[[]string]{ID: "presence", Multiple: true, Value: tc.value, TreeData: testNodes()}))
			if e != nil {
				t.Fatal(e)
			}
			c := testConfig(t, body, "treeselect")
			if string(c["value"]) != tc.want {
				t.Fatalf("selected value=%s", c["value"])
			}
		})
	}
	keys := []int{1}
	p := Props[string]{ID: "separate-key", Value: option.Some("a"), TreeData: testNodes(), TreeExpandedKeys: Keys(keys)}
	keys[0] = 3
	body, _, e := testRender(t, New(p))
	if e != nil {
		t.Fatal(e)
	}
	var source protocol.TreeKeySource
	if e = json.Unmarshal(testConfig(t, body, "treeselect")["expanded"], &source); e != nil {
		t.Fatal(e)
	}
	if string(source.Value) != "[1]" || source.Codec.Items == nil || source.Codec.Items.Kind != "number" {
		t.Fatalf("independent immutable keys lost: %+v", source)
	}
}
func TestSSRNamedFormClaimsTheNativeInputOnce(t *testing.T) {
	type values struct {
		Choice string `json:"choice"`
	}
	ref := form.NewRef("treeselect-form", option.Some(values{Choice: "a"}))
	body, scope, e := testRender(t, form.New(form.Props[values]{Ref: ref}, form.Item(form.ItemProps{Name: form.Path("choice"), Label: "Choice"}, New(Props[string]{ID: "form-choice", TreeData: testNodes()}))))
	if e != nil {
		t.Fatal(e)
	}
	c := testConfig(t, body, "treeselect")
	if string(c["value"]) != `"a"` || len(scope.Models()) != 1 {
		t.Fatalf("Form selected value/model ownership: %s, %d", c["value"], len(scope.Models()))
	}
	if !strings.Contains(body, `id="form-choice"`) || !strings.Contains(body, `data-antgo-field-control="form-choice"`) || !strings.Contains(body, "aria-labelledby=") {
		t.Fatal("native Form input attributes missing")
	}
}
func TestSSRClosedRendererPreparesItsColdTreeSource(t *testing.T) {
	renderer, err := NewRenderer("/treeselect-closed", Props[string]{ID: "closed-renderer", DefaultValue: option.Some("a"), TreeData: testNodes()}, RendererConfig{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := testRender(t, renderer.TreeSelect())
	if err != nil {
		t.Fatal(err)
	}
	var prepared struct {
		State        json.RawMessage
		Presentation struct{ RenderContext json.RawMessage }
	}
	if err = run(t.Context(), "prepare", map[string]any{"config": testConfig(t, body, "treeselect")}, &prepared); err != nil {
		t.Fatal(err)
	}
	var contextValue value.Value
	if err = run(t.Context(), "encode", map[string]any{"value": prepared.Presentation.RenderContext}, &contextValue); err != nil {
		t.Fatal(err)
	}
	renderer.source.request = &rendererRequest{Version: "v1", State: string(prepared.State), RenderContext: contextValue}
	body, _, err = testRender(t, renderer.TreeSelect())
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, "Alpha") || len(testConfig(t, body, "tree")["parent"]) == 0 {
		t.Fatal("closed Renderer omitted its actual cold Tree source")
	}
}

func TestSSRTreeTitleRenderKeepsScalarSelection(t *testing.T) {
	renderer, err := NewRenderer("/treeselect-scalar", Props[string]{
		ID: "scalar-title", Value: option.Some("a"), TreeData: testNodes(),
		TreeTitleRender: func(_ context.Context, info TitleRenderInfo) (content.Node, error) {
			return info.Default, nil
		},
	}, RendererConfig{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := testRender(t, renderer.TreeSelect())
	if err != nil {
		t.Fatal(err)
	}
	cfg := testConfig(t, body, "treeselect")
	if !strings.Contains(string(cfg["titleLabels"]), `"scalar":"Alpha"`) || strings.Contains(string(cfg["sources"]), `"part":"display"`) {
		t.Fatalf("plain title should remain scalar, labels=%s sources=%s", cfg["titleLabels"], cfg["sources"])
	}
	if !regexp.MustCompile(`<div[^>]*data-antgo-part="select-content"[^>]*title="Alpha"[^>]*>Alpha<input`).MatchString(body) {
		t.Fatal("missing scalar selection text or title")
	}
}

func TestSSRGoTitleSourcesKeepTheirPhysicalRolesAndOriginalData(t *testing.T) {
	called, rendered := map[string]int{}, map[string]int{}
	renderer, e := NewRenderer("/treeselect-title", Props[string]{ID: "rich-title", Value: option.Some("a"), TreeData: testNodes(), TreeTitleRender: func(ctx context.Context, info TitleRenderInfo) (content.Node, error) {
		role, ok := ContentRole(ctx)
		if !ok || role.Owner != "rich-title-treeselect" || role.PhysicalOwner == "" || role.Part != "title" && role.Part != "display" {
			return content.Node{}, fmt.Errorf("missing physical title role")
		}
		called[role.PhysicalOwner]++
		control := input.New(input.Props{ID: role.PhysicalOwner + "-input", Bind: state.Bind(state.New(role.PhysicalOwner+"-model", "draft"))})
		return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			actual, ok := ContentRole(ctx)
			if !ok || actual.PhysicalOwner != role.PhysicalOwner {
				return fmt.Errorf("title role changed before rendering")
			}
			rendered[role.PhysicalOwner]++
			return control.Render(ctx, w)
		})), nil
	}}, RendererConfig{Version: "v1"})
	if e != nil {
		t.Fatal(e)
	}
	body, scope, e := testRender(t, renderer.TreeSelect())
	if e != nil {
		t.Fatal(e)
	}
	if len(called) != 6 || len(rendered) != 6 || len(scope.Models()) != 6 {
		t.Fatalf("physical title sources called=%v rendered=%v models=%d", called, rendered, len(scope.Models()))
	}
	for owner, count := range called {
		if count != 1 || rendered[owner] != 1 {
			t.Fatalf("source %s callback=%d render=%d", owner, count, rendered[owner])
		}
	}
	c := testConfig(t, body, "treeselect")
	if !strings.Contains(string(c["treeData"]), `"title":"Alpha"`) || len(c["titleLabels"]) == 0 {
		t.Fatal("title render rewrote original callback data or omitted title source projection")
	}
	if strings.Contains(body, ` style="`) {
		t.Fatal("Go title content bypassed CSP style ownership")
	}
}
func TestNodeSnapshotsPreserveMissingNullAndRejectSourceImpersonation(t *testing.T) {
	fields, e := (FieldNames{Value: "code", Label: "name", Children: "nodes"}).resolved()
	if e != nil {
		t.Fatal(e)
	}
	raw := map[string]any{"code": "a", "name": "Before"}
	frozen := freezeNodes([]Node{{Data: raw}, {Value: option.Null[any](), Title: content.Text("Null")}, {Title: content.Text("Missing")}})
	raw["name"] = "After"
	data, e := prepareNodes("snapshot", frozen, fields)
	if e != nil {
		t.Fatal(e)
	}
	if !strings.Contains(string(data.Records[0]), `"name":"Before"`) || !strings.Contains(string(data.Records[1]), `"code":null`) || strings.Contains(string(data.Records[2]), `"code"`) {
		t.Fatalf("node presence/snapshot lost: %s", data.Records)
	}
	if _, e = prepareNodes("duplicate", freezeNodes([]Node{{Data: map[string]any{"code": "a"}, Value: "a"}}), fields); e == nil {
		t.Fatal("duplicate mapped field accepted")
	}
	if _, e = prepareNodes("fake", freezeNodes([]Node{{Data: map[string]any{"code": "a", "name": map[string]any{"content": "fake-source"}}}}), fields); e == nil {
		t.Fatal("undeclared object title impersonated a Go source")
	}
}

func TestCustomTreePrefixAndRootProviderStayIndependentOfPopup(t *testing.T) {
	body, _, err := testRender(t, config.Provider(config.Props{TreeSelect: &config.TreeSelectConfig{
		Config:     semantic.Config{Class: "provider-tree", Style: semantic.Style{"width": "340px"}},
		AllowClear: ClearOptions{TabIndex: option.Some(-1), Label: option.Some("Clear tree")},
	}}, New(Props[string]{ID: "custom-tree", PrefixCls: "acme", Value: option.Some("a"), TreeData: testNodes(), ClassNames: semantic.ClassNames{"root": "only-root"}, Styles: semantic.Styles{"root": {"opacity": "0.9"}, "popup.root": {"color": "red"}}})))
	if err != nil {
		t.Fatal(err)
	}
	c := testConfig(t, body, "treeselect")
	if string(c["treePrefix"]) != `"acme-tree"` || !strings.Contains(body, "provider-tree") {
		t.Fatalf("wrong prefix or provider class: %s %s", c["treePrefix"], c["callerClass"])
	}
	var popup map[string]string
	if err = json.Unmarshal(c["popupStyle"], &popup); err != nil || len(popup) != 1 || popup["color"] != "red" {
		t.Fatalf("popup inherited root styles: %v %v", popup, err)
	}
	if !strings.Contains(body, `aria-label="Clear tree"`) || !strings.Contains(body, `tabindex="-1"`) {
		t.Fatal("tree clear defaults were lost")
	}
}
