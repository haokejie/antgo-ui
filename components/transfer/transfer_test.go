package transfer

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"strconv"
	"strings"
	"testing"
)

func TestRenderIgnoresInheritedTemplChildren(t *testing.T) {
	for _, inherited := range []bool{false, true} {
		t.Run(strconv.FormatBool(inherited), func(t *testing.T) {
			ctx := render.WithScope(t.Context(), render.NewScope())
			ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
			if err != nil {
				t.Fatal(err)
			}
			calls := 0
			if inherited {
				ctx = templ.WithChildren(ctx, templ.ComponentFunc(func(context.Context, io.Writer) error {
					calls++
					return nil
				}))
			}
			var body bytes.Buffer
			err = New(Props[string]{ID: "direct-transfer", DataSource: []Item{{Key: "a"}}}).Render(ctx, &body)
			if err != nil {
				t.Fatal(err)
			}
			if calls != 0 || !strings.Contains(body.String(), `id="direct-transfer"`) {
				t.Fatal("Transfer consumed its parent's children or did not render")
			}
		})
	}
}

func TestDefaultControlsKeepNativeStructure(t *testing.T) {
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = New(Props[string]{ID: "native-structure", DataSource: []Item{{Key: "a"}}}).Render(ctx, &body); err != nil {
		t.Fatal(err)
	}
	html := body.String()
	if strings.Contains(html, "ant-transfer-list-header-dropdown") {
		t.Fatal("popup class leaked onto the Dropdown trigger")
	}
	count := strings.Index(html, `data-antgo-transfer-count="source"`)
	if count < 0 {
		t.Fatal("Header count is missing")
	}
	end := strings.Index(html[count:], `</span>`)
	if end < 0 || !strings.HasPrefix(html[count+end:], `</span><span class="ant-transfer-list-header-title`) {
		t.Fatal("Header count and title must be adjacent nodes")
	}
	if strings.Count(html, `data-antgo-btn-has-content="false"`) != 4 {
		t.Fatal("default action and its pristine source must preserve absent content")
	}
}

func TestTypedKeysAndScalarLabelContract(t *testing.T) {
	calls := 0
	p, err := cloneProps(Props[string]{DataSource: []Item{{Key: 1, Title: "numeric"}, {Key: "1", Title: "text"}}, Render: func(item Item) RenderResult {
		calls++
		return RenderResult{Label: content.Text("label"), Value: option.Some("filter")}
	}})
	if err != nil {
		t.Fatal(err)
	}
	meta, _, labels, err := sourceRecords(context.Background(), p)
	if err != nil {
		t.Fatal(err)
	}
	if len(meta) != 2 || calls != 2 || labels[0].TextValue() != "label" {
		t.Fatal("render contract lost")
	}
	if meta[0]["key"].(protocol.ComputedValue).Kind == meta[1]["key"].(protocol.ComputedValue).Kind {
		t.Fatal("typed keys collapsed")
	}
	if meta[0]["renderedText"] != "filter" {
		t.Fatal("explicit render value lost")
	}
	p, err = cloneProps(Props[string]{DataSource: []Item{{Key: "a", Title: "unrendered"}}})
	if err != nil {
		t.Fatal(err)
	}
	meta, _, labels, err = sourceRecords(context.Background(), p)
	if err != nil {
		t.Fatal(err)
	}
	if labels[0].IsSet() || meta[0]["renderedText"] != "unrendered" {
		t.Fatal("default render must be null with independent search text")
	}
}
func TestSourceKeysRequireIdentityAndRowKeyWritesFinalRecord(t *testing.T) {
	for _, items := range [][]Item{{{Title: "missing"}}, {{Key: "x"}, {Key: "x"}}} {
		p, err := cloneProps(Props[string]{DataSource: items})
		if err != nil {
			t.Fatal(err)
		}
		if _, _, _, err = sourceRecords(context.Background(), p); err == nil {
			t.Fatal("invalid data identity accepted")
		}
	}
	p, err := cloneProps(Props[string]{DataSource: []Item{{Key: "old", Data: map[string]any{"title": "Title"}}}, RowKey: func(Item) any { return "new" }})
	if err != nil {
		t.Fatal(err)
	}
	_, items, _, err := sourceRecords(context.Background(), p)
	if err != nil {
		t.Fatal(err)
	}
	if items[0].Data.(map[string]any)["key"] != "new" {
		t.Fatal("rowKey was not installed in callback record")
	}
}
func TestSSRUsesNativeDataOrderAndFilteredSelection(t *testing.T) {
	p, err := cloneProps(Props[string]{DataSource: []Item{{Key: "a"}, {Key: "b"}, {Key: "c"}}})
	if err != nil {
		t.Fatal(err)
	}
	meta, _, _, err := sourceRecords(context.Background(), p)
	if err != nil {
		t.Fatal(err)
	}
	wire := map[string]any{"items": meta, "keysCodec": map[string]any{"kind": "array", "items": map[string]any{"kind": "string"}}, "targetKeys": []string{"unknown", "c", "b"}, "selectedKeys": []string{"a", "unknown"}, "search": map[string]any{"defaultValue": ""}, "pagination": map[string]any{"enabled": false}, "rtl": false, "selectedControlled": false, "disabled": false, "semantics": []any{map[string]any{"key": "false", "classNames": map[string]string{}, "styles": []any{}}}}
	var got ssrView
	if err = run(context.Background(), "prepare", map[string]any{"id": "test", "prefix": "ant-transfer", "config": wire}, &got); err != nil {
		t.Fatal(err)
	}
	a, _ := json.Marshal(got.Source.Indexes)
	b, _ := json.Marshal(got.Target.Indexes)
	if string(a) != "[0]" || string(b) != "[2,1]" || got.Source.Status.SelectedCount != 1 {
		t.Fatalf("unexpected native SSR: %s/%s %#v", a, b, got.Source.Status)
	}
}
