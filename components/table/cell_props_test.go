package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"reflect"
	"strings"
	"testing"

	"github.com/a-h/templ"
	htmlnode "golang.org/x/net/html"
)

func cellPropsDocument(t *testing.T, body string) *htmlnode.Node {
	t.Helper()
	doc, err := htmlnode.Parse(strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	return doc
}

func cellPropsChildren(node *htmlnode.Node) []*htmlnode.Node {
	var out []*htmlnode.Node
	if node != nil {
		for child := node.FirstChild; child != nil; child = child.NextSibling {
			if child.Type == htmlnode.ElementNode {
				out = append(out, child)
			}
		}
	}
	return out
}

func TestCellPropsTreeIndicesKeepFlattenedAndRenderIndicesSeparate(t *testing.T) {
	type visit struct {
		key           string
		index, indent int
	}
	var rowCalls, cellCalls, renderCalls, classCalls []visit
	props := Props[advancedTreeRecord]{ID: "cell-props-tree", Pagination: false,
		DataSource: []advancedTreeRecord{{Key: "p", Nodes: []advancedTreeRecord{{Key: "a"}, {Key: "b"}}}, {Key: "q"}},
		Expandable: Expandable[advancedTreeRecord, string]{ChildrenColumnName: "nodes", DefaultExpandAllRows: true},
		OnRow: func(ctx context.Context, row advancedTreeRecord, index int) (RowProps, error) {
			role := ContentRole(ctx)
			if role.Part != "row" || role.RowIndex != index || role.PhysicalOwner == "" {
				return RowProps{}, fmt.Errorf("incorrect row role: %+v", role)
			}
			rowCalls = append(rowCalls, visit{row.Key, index, role.Indent})
			return RowProps{Class: "declared-" + row.Key}, nil
		},
		RowClassName: func(ctx context.Context, row advancedTreeRecord, index, indent int) (string, error) {
			classCalls = append(classCalls, visit{row.Key, index, indent})
			return "computed-" + row.Key, nil
		},
		Columns: []Column[advancedTreeRecord]{{Key: "key", DataIndex: "key", Title: content.Text("Key"),
			OnCell: func(ctx context.Context, row advancedTreeRecord, index int) (CellProps, error) {
				role := ContentRole(ctx)
				if role.Part != "cell-props" || role.RowIndex != index || role.ColumnKey != "key" || role.CellIndex != 0 || role.PhysicalOwner == "" {
					return CellProps{}, fmt.Errorf("incorrect cell props role: %+v", role)
				}
				cellCalls = append(cellCalls, visit{row.Key, index, role.Indent})
				return CellProps{Attrs: templ.Attributes{"data-record": row.Key}}, nil
			},
			Render: func(ctx context.Context, _ value.Value, row advancedTreeRecord, index int) (content.Node, error) {
				role := ContentRole(ctx)
				if role.Part != "cell" || role.RowIndex != index {
					return content.Node{}, fmt.Errorf("incorrect render role: %+v", role)
				}
				renderCalls = append(renderCalls, visit{row.Key, index, role.Indent})
				return content.Text(row.Key), nil
			},
		}},
	}
	body, _, err := renderSummaryTable(t, New(props))
	if err != nil {
		t.Fatal(err)
	}
	want := []visit{{"p", 0, 0}, {"a", 1, 1}, {"b", 2, 1}, {"q", 3, 0}}
	for name, got := range map[string][]visit{"row": rowCalls, "cell": cellCalls, "class": classCalls} {
		if !reflect.DeepEqual(got, want) {
			t.Fatalf("%s callbacks changed: %#v", name, got)
		}
	}
	if !reflect.DeepEqual(renderCalls, []visit{{"p", 0, 0}, {"a", 0, 1}, {"b", 1, 1}, {"q", 1, 0}}) {
		t.Fatal("Render lost native sibling indices", renderCalls)
	}
	doc := cellPropsDocument(t, body)
	for _, v := range want {
		cell := summaryHTML(doc, "data-record", v.key)
		if cell == nil || cell.Parent == nil {
			t.Fatal("missing actual cell", v.key)
		}
		classes := summaryAttr(cell.Parent, "class")
		if !strings.Contains(classes, "computed-"+v.key) || strings.Index(classes, "computed-"+v.key) > strings.Index(classes, "declared-"+v.key) {
			t.Fatal("row class order changed", classes)
		}
	}
}

func TestCellPropsSSRUsesRealSpansScopeNativeAttrsAndEventBindings(t *testing.T) {
	flag := state.New("cell-props-event-model", false)
	click := event.Do[event.DOMEvent](state.Set(flag, true))
	shared := templ.Attributes{}
	style := semantic.Style{}
	var headerCalls []int
	props := Props[summaryRecord]{ID: "cell-props-markup", Pagination: false, DataSource: []summaryRecord{{Key: "a"}, {Key: "b"}},
		ClassNames: semantic.ClassNames{"header.row": "semantic-header", "body.row": "semantic-body"},
		OnRow: func(_ context.Context, row summaryRecord, _ int) (RowProps, error) {
			return RowProps{Class: "caller-row", Attrs: templ.Attributes{"data-row-key": row.Key, "data-false": false}, OnClick: click}, nil
		},
		OnHeaderRow: func(_ context.Context, columns []Column[summaryRecord], index int) (RowProps, error) {
			headerCalls = append(headerCalls, index)
			if len(columns) == 0 {
				return RowProps{}, fmt.Errorf("header callback lost its columns")
			}
			return RowProps{Class: "ignored-header-class", Style: semantic.Style{"color": "red"}, Attrs: templ.Attributes{"data-header-row": fmt.Sprint(index)}, OnClick: click}, nil
		},
		Columns: []Column[summaryRecord]{{Key: "group", Title: content.Text("Group"), Children: []Column[summaryRecord]{
			{Key: "key", DataIndex: "key", Title: content.Text("Key"), ColSpan: option.Some(2), RowScope: "rowgroup",
				OnHeaderCell: func(context.Context, Column[summaryRecord]) (CellProps, error) {
					return CellProps{Class: "caller-header-cell", Attrs: templ.Attributes{"data-header-cell": "key"}, OnClick: click}, nil
				},
				OnCell: func(_ context.Context, row summaryRecord, index int) (CellProps, error) {
					span := 2
					if index == 1 {
						span = 0
					}
					return CellProps{Attrs: templ.Attributes{"data-body-cell": "key-" + row.Key}, RowSpan: option.Some(span), OnClick: click}, nil
				}},
			{Key: "amount", DataIndex: "amount", Title: content.Text("Amount"), ColSpan: option.Some(0),
				OnCell: func(_ context.Context, row summaryRecord, index int) (CellProps, error) {
					shared["data-snapshot"] = row.Key
					style["color"] = []string{"red", "blue"}[index]
					return CellProps{Attrs: shared, Style: style, Events: event.DOMEvents{{Type: event.MouseDown, Binding: click}}}, nil
				}},
		}}},
	}
	body, scope, err := renderSummaryTable(t, New(props))
	if err != nil {
		t.Fatal(err)
	}
	doc := cellPropsDocument(t, body)
	head := summaryHTML(doc, "data-header-row", "0")
	if head == nil || !strings.Contains(summaryAttr(head, "class"), "semantic-header") || strings.Contains(summaryAttr(head, "class"), "ignored-header-class") {
		t.Fatal("HeaderRow class override changed")
	}
	cell := summaryHTML(doc, "data-header-cell", "key")
	if cell == nil || cell.Data != "th" || summaryAttr(cell, "colspan") != "2" || summaryAttr(cell, "scope") != "colgroup" {
		t.Fatal("header span or scope changed")
	}
	first := summaryHTML(doc, "data-body-cell", "key-a")
	if first == nil || first.Data != "th" || summaryAttr(first, "scope") != "rowgroup" || summaryAttr(first, "rowspan") != "2" || summaryAttr(first, "colspan") != "" {
		t.Fatal("Column header span leaked into body, or body rowSpan/scope changed")
	}
	if summaryHTML(doc, "data-body-cell", "key-b") != nil {
		t.Fatal("zero rowSpan cell was rendered")
	}
	for _, key := range []string{"a", "b"} {
		if summaryHTML(doc, "data-snapshot", key) == nil {
			t.Fatal("later callback mutated earlier attrs", key)
		}
		row := summaryHTML(doc, "data-row-key", key)
		if row == nil || summaryAttr(row, "data-false") != "false" {
			t.Fatal("native false data attribute was lost", key)
		}
	}
	if !reflect.DeepEqual(headerCalls, []int{0, 1}) || len(scope.Models()) != 1 {
		t.Fatal("header callbacks or event model registration changed", headerCalls, len(scope.Models()))
	}
	wire, _ := advancedTableConfig(t, body)
	if len(wire.ElementProps.Body) != 2 || wire.ElementProps.Body[0].Props.OnClick == nil || wire.ElementProps.Header[0].Props.OnClick == nil {
		t.Fatal("row/header event bindings missing")
	}
	for index, row := range wire.ElementProps.Body {
		for _, cell := range row.Cells {
			if cell.Column == "amount" {
				if len(cell.Props.Events) != 1 || cell.Props.Style == nil {
					t.Fatal("cell DOM listener or style missing")
				}
				raw, _ := json.Marshal(cell.Props.Style)
				if !strings.Contains(string(raw), []string{"red", "blue"}[index]) {
					t.Fatal("later callback mutated earlier style", string(raw))
				}
			}
		}
	}
}

func TestCellPropsHiddenAndZeroSpanNeverMountBusinessContent(t *testing.T) {
	for _, hidden := range []bool{false, true} {
		calls, titleCalls, onCellCalls := 0, 0, 0
		props := Props[summaryRecord]{ID: "cell-props-hidden", Pagination: false, DataSource: []summaryRecord{{Key: "a"}}, Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key", Hidden: hidden,
			Title: content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				titleCalls++
				return input.New(input.Props{ID: "hidden-title", Bind: state.Bind(state.New("hidden-title-model", "title"))}).Render(ctx, w)
			})),
			OnCell: func(context.Context, summaryRecord, int) (CellProps, error) {
				onCellCalls++
				return CellProps{ColSpan: option.Some(0), OnClick: event.Do[event.DOMEvent](state.Set(state.New("hidden-click-model", false), true))}, nil
			},
			Render: func(context.Context, value.Value, summaryRecord, int) (content.Node, error) {
				calls++
				return content.View(input.New(input.Props{ID: "hidden-body", Bind: state.Bind(state.New("hidden-body-model", "body"))})), nil
			},
		}}}
		body, scope, err := renderSummaryTable(t, New(props))
		if err != nil {
			t.Fatal(err)
		}
		if calls != 0 || strings.Contains(body, "id=\"hidden-body\"") {
			t.Fatal("invisible body content was evaluated")
		}
		if hidden {
			wire, _ := advancedTableConfig(t, body)
			if wire.ElementProps.DynamicRows {
				t.Fatal("hidden callbacks must not require current-page Go properties")
			}
			if titleCalls != 0 || onCellCalls != 0 || len(scope.Models()) != 0 {
				t.Fatal("hidden column ran callbacks or registered models", titleCalls, onCellCalls, len(scope.Models()))
			}
			rows := cellPropsChildren(summaryHTML(cellPropsDocument(t, body), "data-antgo-table-body", ""))
			found := false
			for _, row := range rows {
				if summaryAttr(row, "data-antgo-table-row") == `"a"` {
					found = true
					if len(cellPropsChildren(row)) != 1 || cellPropsChildren(row)[0].Data != "td" {
						t.Fatal("all-hidden table lost its original empty placeholder cell")
					}
				}
			}
			if !found {
				t.Fatal("all-hidden table lost its record row")
			}
		} else {
			if titleCalls != 1 || onCellCalls != 1 || len(scope.Models()) != 1 {
				t.Fatal("zero-span body mounted content/event models or duplicated visible title", titleCalls, onCellCalls, len(scope.Models()))
			}
			wire, _ := advancedTableConfig(t, body)
			if wire.ElementProps.Body[0].Cells[0].Props.OnClick != nil {
				t.Fatal("invisible cell registered its click binding")
			}
		}
	}
}

func TestCellPropsDeclarationSnapshotAndInvalidInputs(t *testing.T) {
	props := Props[summaryRecord]{ID: "cell-props-snapshot", Pagination: false, DataSource: []summaryRecord{{Key: "a"}}, Columns: []Column[summaryRecord]{{Key: "group", Title: content.Text("Group"), Children: []Column[summaryRecord]{{Key: "key", DataIndex: "key", Title: content.Text("Key"), ColSpan: option.Some(1), RowSpan: option.Some(1), RowScope: "row"}}}}}
	component := New(props)
	props.Columns[0].Children[0].Hidden = true
	props.Columns[0].Children[0].ColSpan = option.Some(0)
	props.Columns[0].Children[0].RowScope = "invalid"
	body, _, err := renderSummaryTable(t, component)
	if err != nil {
		t.Fatal(err)
	}
	cell := summaryHTML(cellPropsDocument(t, body), "data-antgo-table-cell", "key")
	if cell == nil || cell.Data != "th" || summaryAttr(cell, "scope") != "row" {
		t.Fatal("component reread a mutated column declaration")
	}
	wire, _ := advancedTableConfig(t, body)
	if wire.Columns[0].Children[0].ColSpan == nil || *wire.Columns[0].Children[0].ColSpan != 1 || wire.Columns[0].Children[0].RowSpan == nil || *wire.Columns[0].Children[0].RowSpan != 1 {
		t.Fatal("explicit unit spans lost presence")
	}
	for _, kind := range []string{"scope", "column span", "cell span", "row attrs", "event options"} {
		t.Run(kind, func(t *testing.T) {
			calls := 0
			p := Props[summaryRecord]{ID: "cell-props-invalid", Pagination: false, DataSource: []summaryRecord{{Key: "a"}}, Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key", Render: func(context.Context, value.Value, summaryRecord, int) (content.Node, error) {
				calls++
				return content.Text("body"), nil
			}}}}
			switch kind {
			case "scope":
				p.Columns[0].RowScope = "col"
			case "column span":
				p.Columns[0].ColSpan = option.Null[int]()
			case "cell span":
				p.Columns[0].OnCell = func(context.Context, summaryRecord, int) (CellProps, error) {
					return CellProps{RowSpan: option.Some(-1)}, nil
				}
			case "row attrs":
				p.OnRow = func(context.Context, summaryRecord, int) (RowProps, error) {
					return RowProps{Attrs: templ.Attributes{"onclick": "bad()"}}, nil
				}
			case "event options":
				p.OnRow = func(context.Context, summaryRecord, int) (RowProps, error) {
					return RowProps{Events: event.DOMEvents{{Type: event.MouseDown, Binding: event.Do[event.DOMEvent](state.Set(state.New("invalid-event", false), true)), Passive: true, PreventDefault: true}}}, nil
				}
			}
			_, _, err := renderSummaryTable(t, New(p))
			if err == nil || calls != 0 {
				t.Fatal("invalid element declaration reached business Render", kind, err, calls)
			}
		})
	}
}
