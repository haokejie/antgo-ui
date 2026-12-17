package table

import (
	"bytes"
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"html"
	"net/http/httptest"
	"reflect"
	"regexp"
	"strings"
	"testing"
)

type advancedTreeRecord struct {
	Key   string               `json:"key"`
	Nodes []advancedTreeRecord `json:"nodes,omitempty"`
}

func advancedTableConfig(t *testing.T, markup string) (protocol.TableConfig, json.RawMessage) {
	t.Helper()
	match := regexp.MustCompile(`<div\b[^>]*data-antgo-component="table"[^>]*data-antgo-props="([^"]*)"`).FindStringSubmatch(markup)
	if len(match) != 2 {
		t.Fatal("missing public Table configuration")
	}
	raw := json.RawMessage(html.UnescapeString(match[1]))
	config, err := protocol.Decode[protocol.TableConfig]("TableConfig", raw)
	if err != nil {
		t.Fatal(err)
	}
	return config, raw
}

func TestAdvancedRecursiveEventRecordsKeepPresenceAndDecode(t *testing.T) {
	if _, err := event.NewEndpoint[Change[advancedTreeRecord]]("/table/tree-change", func(context.Context, Change[advancedTreeRecord]) (event.Result, error) { return event.Result{}, nil }); err != nil {
		t.Fatalf("recursive records must not require a recursive event codec: %v", err)
	}
	wire := []byte(`{"pagination":{"kind":"object","object":{"fields":{}}},"filters":{},"sorter":{"kind":"object","object":{"fields":{}}},"extra":{"action":"filter","currentDataSource":{"kind":"array","array":{"length":1,"items":{"0":{"kind":"object","object":{"fields":{"key":{"kind":"string","scalar":"parent"},"nodes":{"kind":"array","array":{"length":3,"items":{"0":{"kind":"object","object":{"fields":{"key":{"kind":"string","scalar":"null-child"},"nodes":{"kind":"null"}}}},"1":{"kind":"object","object":{"fields":{"key":{"kind":"string","scalar":"empty-child"},"nodes":{"kind":"array","array":{"length":0,"items":{}}}}}},"2":{"kind":"object","object":{"fields":{"key":{"kind":"string","scalar":"absent-child"}}}}}}}}}}}}}}}`)
	shape, err := codec.For[Change[advancedTreeRecord]]()
	if err != nil {
		t.Fatal(err)
	}
	if err = codec.Validate(shape, wire); err != nil {
		t.Fatal(err)
	}
	var change Change[advancedTreeRecord]
	if err = json.Unmarshal(wire, &change); err != nil {
		t.Fatal(err)
	}
	rows, err := change.Extra.Rows()
	if err != nil || len(rows) != 1 || len(rows[0].Nodes) != 3 || rows[0].Nodes[0].Nodes != nil || rows[0].Nodes[1].Nodes == nil {
		t.Fatalf("typed recursive records changed: %#v %v", rows, err)
	}
	parent, _, _ := change.Extra.CurrentDataSource.Lookup(0)
	children, _, _ := parent.Lookup("nodes")
	for index, present := range []bool{true, true, false} {
		child, _, _ := children.Lookup(index)
		nodes, exists, err := child.Lookup("nodes")
		if err != nil || exists != present || index == 0 && !nodes.IsNull() || index == 1 && nodes.Kind() != "array" {
			t.Fatalf("child %d presence changed: %v %s %v", index, exists, nodes.Kind(), err)
		}
	}
	expanded := Expand[advancedTreeRecord]{Expanded: true, Record: parent}
	row, err := expanded.Row()
	if err != nil || !reflect.DeepEqual(row, rows[0]) {
		t.Fatalf("expanded event record changed: %#v %v", row, err)
	}
}

// The request fixture wraps an actual source snapshot in the public lossless
// event value protocol; it does not construct or alter any Table hook state.
func advancedComputedJSON(t *testing.T, raw json.RawMessage) json.RawMessage {
	t.Helper()
	var input any
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	if err := decoder.Decode(&input); err != nil {
		t.Fatal(err)
	}
	var wrap func(any) any
	wrap = func(input any) any {
		switch item := input.(type) {
		case nil:
			return map[string]any{"kind": "null"}
		case bool:
			return map[string]any{"kind": "boolean", "scalar": item}
		case string:
			return map[string]any{"kind": "string", "scalar": item}
		case json.Number:
			return map[string]any{"kind": "number", "number": string(item)}
		case []any:
			items := map[string]any{}
			for index, value := range item {
				key, _ := json.Marshal(index)
				items[string(key)] = wrap(value)
			}
			return map[string]any{"kind": "array", "array": map[string]any{"length": len(item), "items": items}}
		case map[string]any:
			fields := map[string]any{}
			for key, value := range item {
				fields[key] = wrap(value)
			}
			return map[string]any{"kind": "object", "object": map[string]any{"fields": fields}}
		default:
			t.Fatalf("unsupported request fixture %T", input)
			return nil
		}
	}
	encoded, err := json.Marshal(wrap(input))
	if err != nil {
		t.Fatal(err)
	}
	return encoded
}

func TestExpandableForceRenderRespectsControlledKeysAndRowEligibility(t *testing.T) {
	for _, tc := range []struct {
		name  string
		force bool
		want  map[string]bool
	}{
		{"lazy", false, map[string]bool{"a": true}},
		{"forced", true, map[string]bool{"a": true, "c": false}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			calls := map[string]bool{}
			props := Props[advancedTreeRecord]{
				ID:         "forced-details",
				DataSource: []advancedTreeRecord{{Key: "a"}, {Key: "b"}, {Key: "c"}, {Key: "off-page"}},
				Columns:    []Column[advancedTreeRecord]{{Key: "key", DataIndex: "key", Title: content.Text("Key")}},
				Pagination: PaginationConfig{DefaultPageSize: option.Some(3.0)},
				Expandable: Expandable[advancedTreeRecord, string]{
					ForceRender: tc.force, ExpandedRowKeys: option.Some([]string{"a"}),
					RowExpandable: expr.Call("not", expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("key")), expr.Literal("b"))),
					ExpandedRowRender: func(_ context.Context, row advancedTreeRecord, _, _ int, open bool) (content.Node, error) {
						if _, seen := calls[row.Key]; seen {
							t.Fatalf("rendered %q twice", row.Key)
						}
						calls[row.Key] = open
						return content.Text("detail-" + row.Key), nil
					},
				},
			}
			renderer, err := NewRenderer("/table/forced-details", props, RendererConfig[advancedTreeRecord]{Version: "test-v1"})
			if err != nil {
				t.Fatal(err)
			}
			body, _, err := renderSummaryTable(t, renderer.Table())
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(calls, tc.want) {
				t.Fatalf("expanded content = %v, want %v", calls, tc.want)
			}
			detail := summaryHTML(cellPropsDocument(t, body), "data-antgo-table-expanded-row", `"c"`)
			if (detail != nil) != tc.force || (detail != nil && summaryAttr(detail, "data-antgo-table-expanded-open") != "false") {
				t.Fatalf("unexpected collapsed detail for forceRender=%v", tc.force)
			}
		})
	}
}

func TestVirtualForceRenderOnlyMountsDetailsInTheVisibleWindow(t *testing.T) {
	var calls []int
	props := Props[summaryRecord]{
		ID: "virtual-forced", Virtual: true, Pagination: false,
		DataSource: virtualSSRRecords(500), Scroll: &ScrollConfig{X: 400, Y: 120},
		Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key", Title: content.Text("Record"), Width: 400}},
		Expandable: Expandable[summaryRecord, string]{
			ForceRender: true,
			ExpandedRowRender: func(_ context.Context, row summaryRecord, index, _ int, open bool) (content.Node, error) {
				if open || index != len(calls) {
					t.Fatalf("unexpected detail at index %d, expanded=%v", index, open)
				}
				calls = append(calls, index)
				return content.Text(row.Key), nil
			},
		},
	}
	renderer, err := NewRenderer("/table/virtual-forced", props, RendererConfig[summaryRecord]{Version: "test-v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := renderSummaryTable(t, renderer.Table())
	if err != nil {
		t.Fatal(err)
	}
	rows := virtualSSRNormalRows(cellPropsDocument(t, body))
	if len(calls) != len(rows) || len(calls) == 0 || len(calls) >= 20 {
		t.Fatalf("prepared details %v for %d visible rows", calls, len(rows))
	}
}

func TestAdvancedRendererRetainsMountedDetailWithoutRenderingForbiddenOrHiddenRows(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	var calls []string
	props := Props[advancedTreeRecord]{ID: "table-detail-contract", DataSource: []advancedTreeRecord{{Key: "a"}, {Key: "b"}, {Key: "hidden"}}, Columns: []Column[advancedTreeRecord]{{Key: "key", DataIndex: "key", Title: content.Text("Key")}}, Pagination: PaginationConfig{DefaultPageSize: option.Some(2.0)}, Expandable: Expandable[advancedTreeRecord, string]{ExpandedRowKeys: option.Some([]string{"a", "b"}), RowExpandable: expr.Call("not", expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("key")), expr.Literal("b"))), ExpandedRowRender: func(ctx context.Context, row advancedTreeRecord, index, indent int, open bool) (content.Node, error) {
		role := ContentRole(ctx)
		if row.Key != "a" || index != 0 || indent != 1 || role.Owner != "table-detail-contract" || role.Part != "expanded" || role.RowIndex != index || role.Indent != indent {
			t.Fatalf("incorrect detail callback: %s/%d/%d/%+v", row.Key, index, indent, role)
		}
		calls = append(calls, row.Key+map[bool]string{true: ":open", false: ":closed"}[open])
		return content.Text("detail:" + row.Key), nil
	}}}
	renderer, err := NewRenderer("/table/detail-contract/render", props, RendererConfig[advancedTreeRecord]{Version: "test-v1"})
	if err != nil {
		t.Fatal(err)
	}
	var document bytes.Buffer
	if err = app.Document(antgo.PageProps{}, renderer.Table()).Render(t.Context(), &document); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(calls, []string{"a:open"}) {
		t.Fatalf("initial renderer called forbidden/hidden rows: %v", calls)
	}
	c, tableRaw := advancedTableConfig(t, document.String())
	var seed struct{ State json.RawMessage }
	if err = run(t.Context(), "prepare", map[string]any{"config": tableRaw, "prefix": c.Prefix}, &seed); err != nil {
		t.Fatal(err)
	}
	pageMatch := regexp.MustCompile(`<script[^>]*id="antgo-config"[^>]*>([^<]*)</script>`).FindStringSubmatch(document.String())
	if len(pageMatch) != 2 {
		t.Fatal("missing page protocol")
	}
	page, err := protocol.Decode[protocol.PageConfig]("PageConfig", []byte(pageMatch[1]))
	if err != nil {
		t.Fatal(err)
	}
	if c.Renderer == nil || c.Renderer.Binding.Schema == nil {
		t.Fatal("missing public Renderer binding")
	}
	data, err := json.Marshal(map[string]any{"version": "test-v1", "state": advancedComputedJSON(t, seed.State), "renderContext": advancedComputedJSON(t, json.RawMessage(`{"expandedKeys":[],"pagination":{"current":1,"pageSize":2}}`))})
	if err != nil {
		t.Fatal(err)
	}
	envelope := protocol.Envelope{Protocol: protocol.Version, Build: page.Build, Scope: page.Scope, Request: "detail-closed", Instance: props.ID, Event: "table.render", Schema: *c.Renderer.Binding.Schema, Sequence: 1, Region: c.Renderer.Bank, Revision: 1, Regions: map[string]int{c.Renderer.Bank: 1}, Data: data}
	themeMatch := regexp.MustCompile(`<div\b[^>]*id="table-detail-contract"[^>]*data-antgo-theme="([^"]+)"`).FindStringSubmatch(document.String())
	if len(themeMatch) != 2 {
		t.Fatal("missing actual Table theme scope")
	}
	display := &protocol.ThemeContext{
		Registry: page.ThemeRuntime.Stamp, Origin: html.UnescapeString(themeMatch[1]),
		Regions: map[string]string{c.Renderer.Bank: html.UnescapeString(themeMatch[1])},
		Layouts: map[string]protocol.LayoutContext{c.Renderer.Bank: {}}, Revisions: map[string]int{},
	}
	for _, scope := range page.Themes {
		display.Scopes = append(display.Scopes, scope.Definition)
		display.Revisions[scope.Definition.Id] = 1
	}
	envelope.Context = display
	body, err := json.Marshal(envelope)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest("POST", renderer.Path(), bytes.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	app.EventHandler(renderer).ServeHTTP(response, request)
	if response.Code != 200 {
		t.Fatalf("closed detail frame rejected: %d %s", response.Code, response.Body.String())
	}
	if !reflect.DeepEqual(calls, []string{"a:open", "a:closed"}) {
		t.Fatalf("mounted detail or rowExpandable gate changed: %v", calls)
	}
}

func TestAdvancedTreeVisibleIndicesAndWholeScrollOverride(t *testing.T) {
	for _, sample := range []struct {
		name   string
		local  *ScrollConfig
		header bool
		x, y   string
	}{{"inherited", nil, true, "640", "180"}, {"zero-and-union", &ScrollConfig{X: true, Y: 0, ScrollToFirstRowOnChange: option.Some(false)}, true, "true", "0"}, {"empty-replacement", &ScrollConfig{}, false, "", ""}} {
		t.Run(sample.name, func(t *testing.T) {
			ctx := render.WithScope(t.Context(), render.NewScope())
			ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
			if err != nil {
				t.Fatal(err)
			}
			var rows []string
			var title []advancedTreeRecord
			props := Props[advancedTreeRecord]{ID: "table-tree-contract", Scroll: sample.local, DataSource: []advancedTreeRecord{{Key: "parent", Nodes: []advancedTreeRecord{{Key: "child"}}}, {Key: "off-page"}}, Pagination: PaginationConfig{DefaultPageSize: option.Some(1.0)}, Expandable: Expandable[advancedTreeRecord, string]{ChildrenColumnName: "nodes", DefaultExpandAllRows: true}, Columns: []Column[advancedTreeRecord]{{Key: "key", DataIndex: "key", Render: func(ctx context.Context, v value.Value, row advancedTreeRecord, index int) (content.Node, error) {
				role := ContentRole(ctx)
				if index != 0 || role.RowIndex != 0 || role.Part != "cell" || role.ColumnKey != "key" {
					t.Fatalf("tree sibling index changed: %+v/%d", role, index)
				}
				if row.Key == "parent" && role.Indent != 0 || row.Key == "child" && role.Indent != 1 {
					t.Fatalf("tree indent changed: %s/%+v", row.Key, role)
				}
				var text string
				if err := v.Decode(&text); err != nil || text != row.Key {
					t.Fatalf("cell record projection: %s/%s %v", text, row.Key, err)
				}
				rows = append(rows, row.Key)
				return content.Text(row.Key), nil
			}}}, Title: func(_ context.Context, current []advancedTreeRecord) (content.Node, error) {
				title = current
				return content.Text("current roots"), nil
			}}
			var output bytes.Buffer
			view := config.Provider(config.Props{Table: &config.TableConfig{Scroll: &config.TableScrollConfig{X: 640, Y: 180}}}, New(props))
			if err = view.Render(ctx, &output); err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(rows, []string{"parent", "child"}) || len(title) != 1 || title[0].Key != "parent" || len(title[0].Nodes) != 1 {
				t.Fatalf("visible tree/page callbacks changed: cells=%v title=%#v", rows, title)
			}
			c, _ := advancedTableConfig(t, output.String())
			if c.Scroll == nil || string(c.Scroll.X) != sample.x || string(c.Scroll.Y) != sample.y {
				t.Fatalf("scroll object was merged or zero was dropped: %+v", c.Scroll)
			}
			if sample.name == "zero-and-union" && (c.Scroll.ScrollToFirstRowOnChange == nil || *c.Scroll.ScrollToFirstRowOnChange) {
				t.Fatal("explicit false scroll behavior was dropped")
			}
			if strings.Contains(output.String(), "data-antgo-table-header-holder") != sample.header {
				t.Fatal("fixed header did not follow the resolved scroll object")
			}
		})
	}
}

func TestExpandAllHeaderAndInertMeasurement(t *testing.T) {
	props := Props[advancedTreeRecord]{
		ID: "expand-all", DataSource: []advancedTreeRecord{{Key: "a"}, {Key: "b"}}, Pagination: false, Scroll: &ScrollConfig{Y: 120},
		Columns: []Column[advancedTreeRecord]{{Key: "key", DataIndex: "key", Title: content.Text("Key")}},
		Expandable: Expandable[advancedTreeRecord, string]{ShowExpandAll: true, ExpandedRowRender: func(_ context.Context, row advancedTreeRecord, _, _ int, _ bool) (content.Node, error) {
			return content.Text(row.Key), nil
		}},
	}
	renderer, err := NewRenderer("/table/all", props, RendererConfig[advancedTreeRecord]{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := renderSummaryTable(t, renderer.Table())
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `data-antgo-table-expand-all`) || !strings.Contains(body, `aria-label="Expand all rows"`) || !strings.Contains(body, `aria-hidden="true" inert`) {
		t.Fatal("missing localized expand-all button or inert measure row")
	}
	expandable := props.Expandable.(Expandable[advancedTreeRecord, string])
	expandable.RenderColumnTitle = func(_ context.Context, icon content.Node) (content.Node, error) { return icon, nil }
	expandable.ExpandIcon = func(_ context.Context, _ ExpandIconInfo[advancedTreeRecord]) (content.Node, error) {
		t.Fatal("components.ExpandIcon must take precedence")
		return content.Node{}, nil
	}
	props.Expandable = expandable
	props.Components.ExpandIcon = func(_ context.Context, info ExpandIconInfo[any]) (content.Node, error) {
		if info.Type == "all" && info.Record == nil && info.Expandable {
			return content.Text("Toggle all"), nil
		}
		return content.Text("Toggle " + info.Record.(advancedTreeRecord).Key), nil
	}
	renderer, err = NewRenderer("/table/custom-all", props, RendererConfig[advancedTreeRecord]{Version: "v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err = renderSummaryTable(t, renderer.Table())
	if err != nil {
		t.Fatal(err)
	}
	body, _, _ = strings.Cut(body, `<template data-antgo-table-sources=`)
	for _, label := range []string{"Toggle all", "Toggle a", "Toggle b"} {
		if strings.Count(body, ">"+label+"<") != 1 {
			t.Fatalf("missing custom control %q", label)
		}
	}
}
