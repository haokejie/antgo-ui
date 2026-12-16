package table

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	htmlnode "golang.org/x/net/html"
	"io"
	"reflect"
	"strings"
	"testing"
)

type summaryRecord struct {
	Key    string `json:"key"`
	Amount int    `json:"amount"`
	Kind   string `json:"kind"`
}

func renderSummaryTable(t *testing.T, node templ.Component) (string, *render.Scope, error) {
	t.Helper()
	scope := render.NewScope()
	ctx := render.WithScope(t.Context(), scope)
	ctx, _, err := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		return "", scope, err
	}
	var body bytes.Buffer
	err = node.Render(ctx, &body)
	return body.String(), scope, err
}
func summaryHTML(node *htmlnode.Node, attr, value string) *htmlnode.Node {
	if node == nil {
		return nil
	}
	for _, a := range node.Attr {
		if a.Key == attr && a.Val == value {
			return node
		}
	}
	for c := node.FirstChild; c != nil; c = c.NextSibling {
		if found := summaryHTML(c, attr, value); found != nil {
			return found
		}
	}
	return nil
}
func summaryAttr(node *htmlnode.Node, attr string) string {
	for _, a := range node.Attr {
		if a.Key == attr {
			return a.Val
		}
	}
	return ""
}

func TestSummaryReceivesRealSortedFilteredPageAndRendersContentOnce(t *testing.T) {
	var received []string
	renders := 0
	props := Props[summaryRecord]{ID: "summary-page", DataSource: []summaryRecord{{"a", 1, "keep"}, {"b", 4, "keep"}, {"c", 6, "omit"}, {"d", 3, "keep"}}, Pagination: PaginationConfig{DefaultPageSize: option.Some(float64(1)), DefaultCurrent: option.Some(float64(2))}, RowSelection: Selection[string]{}, Columns: []Column[summaryRecord]{{Key: "amount", DataIndex: "amount", Sorter: expr.Call("subtract", expr.Get(expr.Get(expr.Value(), expr.Literal("record1")), expr.Literal("amount")), expr.Get(expr.Get(expr.Value(), expr.Literal("record2")), expr.Literal("amount"))), DefaultSortOrder: option.Some(Descend), Filters: []Filter{{Text: "Keep", Value: "keep"}}, DefaultFilteredValue: option.Some([]any{"keep"}), OnFilter: expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("kind")), expr.Get(expr.Value(), expr.Literal("value")))}}}
	props.Summary = func(ctx context.Context, rows []summaryRecord) (Summary, error) {
		if role := ContentRole(ctx); role.Part != "summary" || role.Owner != props.ID {
			t.Fatal("missing callback role", role)
		}
		for _, row := range rows {
			received = append(received, row.Key)
		}
		return Summary{Rows: []SummaryRow{{Key: key.String("total"), Style: semantic.Style{"background-color": "lightyellow"}, Attrs: templ.Attributes{"aria-label": "page totals"}, OnClick: event.Do[event.DOMEvent](state.Set(state.New("summary-click", false), true)), Cells: []SummaryCell{{Index: 0, Content: content.Text("Total")}, {Index: 1, Content: content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			renders++
			role := ContentRole(ctx)
			if role.Part != "summary-cell" || role.ColumnKey != "amount" || role.CellIndex != 1 || role.RowIndex != 0 || role.PhysicalOwner == "" {
				return fmt.Errorf("incorrect cell role: %+v", role)
			}
			return input.New(input.Props{ID: role.PhysicalOwner + "-input", Bind: state.Bind(state.New(role.PhysicalOwner+"-model", "draft"))}).Render(ctx, w)
		}))}}}}}, nil
	}
	body, scope, err := renderSummaryTable(t, New(props))
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(received, []string{"d"}) || renders != 1 {
		t.Fatal("summary did not use the real current page or rendered Go content twice", received, renders)
	}
	wire, _ := advancedTableConfig(t, body)
	if wire.Summary == nil || wire.Summary.Fixed != nil || len(wire.Summary.Rows) != 1 || wire.Summary.Rows[0].OnClick == nil || wire.Summary.Rows[0].Style == nil || len(wire.Summary.Rows[0].Cells) != 2 {
		t.Fatal("summary metadata lost its declarations", wire.Summary)
	}
	if len(scope.Models()) != 2 {
		t.Fatal("Go content did not register its actual models once")
	}
	doc, err := htmlnode.Parse(strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	footer := summaryHTML(doc, "data-antgo-table-summary", "")
	if footer == nil || footer.Data != "tfoot" || footer.Parent != summaryHTML(doc, "data-antgo-table-body-table", "") {
		t.Fatal("normal summary is not a real body-table tfoot")
	}
}

func TestSummaryPlacementUsesNativeFixedHeaderGateAndHiddenCellMounts(t *testing.T) {
	for _, test := range []struct {
		name       string
		fixed      any
		scroll     bool
		showHeader bool
		place      string
	}{{"omitted", nil, false, true, "body"}, {"explicit-false", false, true, true, "body"}, {"no-fixed-header", true, false, true, "body"}, {"true-bottom", true, true, true, "bottom"}, {"top", SummaryTop, true, true, "top"}, {"bottom", SummaryBottom, true, true, "bottom"}, {"hidden-top", SummaryTop, true, false, "none"}} {
		t.Run(test.name, func(t *testing.T) {
			renders := 0
			props := Props[summaryRecord]{ID: "summary-placement", DataSource: []summaryRecord{{Key: "a", Amount: 1}}, Columns: []Column[summaryRecord]{{Key: "amount", DataIndex: "amount", Width: 180, Fixed: FixEnd}}, Pagination: false, ShowHeader: option.Some(test.showHeader), Summary: func(context.Context, []summaryRecord) (Summary, error) {
				return Summary{Fixed: test.fixed, Rows: []SummaryRow{{Cells: []SummaryCell{{Index: 0, ColSpan: option.Some(0), Content: content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { t.Error("zero-span content mounted"); return nil }))}, {Index: 0, ColSpan: option.Some(1), RowSpan: option.Some(2), Align: "right", Content: content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
					renders++
					_, err := io.WriteString(w, "native total")
					return err
				}))}}}}}, nil
			}}
			if test.scroll {
				props.Scroll = &ScrollConfig{X: 500, Y: 100}
			}
			body, _, err := renderSummaryTable(t, New(props))
			if err != nil {
				t.Fatal(err)
			}
			wire, _ := advancedTableConfig(t, body)
			if wire.Summary == nil || wire.Summary.Rows[0].Cells[0].ColSpan == nil || *wire.Summary.Rows[0].Cells[0].ColSpan != 0 || wire.Summary.Rows[0].Cells[1].RowSpan == nil || *wire.Summary.Rows[0].Cells[1].RowSpan != 2 {
				t.Fatal("span presence was lost")
			}
			doc, err := htmlnode.Parse(strings.NewReader(body))
			if err != nil {
				t.Fatal(err)
			}
			footer := summaryHTML(doc, "data-antgo-table-summary", "")
			if test.place == "none" {
				if footer != nil || renders != 0 {
					t.Fatal("unmounted top summary rendered Go children")
				}
				return
			}
			if footer == nil || renders != 1 {
				t.Fatal("visible summary content missing", renders)
			}
			parent := footer.Parent
			attr := "data-antgo-table-body-table"
			if test.place == "top" {
				attr = "data-antgo-table-header-table"
			} else if test.place == "bottom" {
				attr = "data-antgo-table-summary-table"
			}
			found := false
			for _, a := range parent.Attr {
				if a.Key == attr {
					found = true
				}
			}
			if !found {
				t.Fatal("native summary mounted in wrong table", test.place)
			}
			cell := summaryHTML(footer, "data-antgo-table-summary-position", "0-1")
			if cell == nil || summaryAttr(cell, "rowspan") != "2" || summaryHTML(footer, "data-antgo-table-summary-position", "0-0") != nil {
				t.Fatal("native cell span plan was not applied")
			}
		})
	}
}

func TestSummaryRendererReplaysActualPageContextAndValidatesDeclarations(t *testing.T) {
	var pages [][]string
	props := Props[summaryRecord]{ID: "summary-renderer", DataSource: []summaryRecord{{Key: "a"}, {Key: "b"}, {Key: "c"}}, Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key"}}, Pagination: PaginationConfig{DefaultPageSize: option.Some(float64(2))}, Summary: func(_ context.Context, rows []summaryRecord) (Summary, error) {
		page := []string{}
		for _, row := range rows {
			page = append(page, row.Key)
		}
		pages = append(pages, page)
		return Summary{Rows: []SummaryRow{{Cells: []SummaryCell{{Index: 0, Content: content.Text(strings.Join(page, ","))}}}}}, nil
	}}
	r, err := NewRenderer("/summary-renderer", props, RendererConfig[summaryRecord]{Version: "summary-v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := renderSummaryTable(t, r.Table())
	if err != nil {
		t.Fatal(err)
	}
	wire, rawConfig := advancedTableConfig(t, body)
	var seed struct{ State json.RawMessage }
	if err = run(t.Context(), "prepare", map[string]any{"config": rawConfig, "prefix": wire.Prefix}, &seed); err != nil {
		t.Fatal(err)
	}
	var request rendererRequest
	request.Version = "summary-v1"
	if err = json.Unmarshal(advancedComputedJSON(t, seed.State), &request.State); err != nil {
		t.Fatal(err)
	}
	if err = json.Unmarshal(advancedComputedJSON(t, json.RawMessage(`{"pagination":{"current":2,"pageSize":2},"expandedKeys":[]}`)), &request.RenderContext); err != nil {
		t.Fatal(err)
	}
	source := *r.source
	source.request = &request
	current := clone(r.props)
	current.renderer = &source
	if _, _, err = renderSummaryTable(t, New(current)); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(pages, [][]string{{"a", "b"}, {"c"}}) {
		t.Fatal("Renderer used stale or unpaged summary data", pages)
	}
	for _, summary := range []Summary{{Fixed: "invalid"}, {Fixed: 0}, {Rows: []SummaryRow{{Key: key.String("dup")}, {Key: key.String("dup")}}}, {Rows: []SummaryRow{{Cells: []SummaryCell{{Index: -1}}}}}, {Rows: []SummaryRow{{Cells: []SummaryCell{{Index: 0, ColSpan: option.Null[int]()}}}}}} {
		p := props
		p.Summary = func(context.Context, []summaryRecord) (Summary, error) { return summary, nil }
		if _, _, err = renderSummaryTable(t, New(p)); err == nil {
			t.Fatal("invalid summary declaration rendered")
		}
	}
}

func TestSummarySnapshotsReturnedDeclarationsBeforeRenderingGoChildren(t *testing.T) {
	rows := []SummaryRow{{Attrs: templ.Attributes{"title": "declared"}, Style: semantic.Style{"opacity": ".7"}, Cells: []SummaryCell{{Index: 0}, {Index: 1, ColSpan: option.Some(1), Content: content.Text("frozen-second-cell")}}}}
	rows[0].Cells[0].Content = content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		rows[0].Attrs["title"] = "mutated"
		rows[0].Style["opacity"] = ".1"
		rows[0].Cells[1].Content = content.Text("mutated-second-cell")
		rows[0].Cells[1].ColSpan = option.Some(5)
		_, err := io.WriteString(w, "first-cell")
		return err
	}))
	props := Props[summaryRecord]{ID: "summary-snapshot", DataSource: []summaryRecord{{Key: "a"}}, Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key"}, {Key: "kind", DataIndex: "kind"}}, Pagination: false, Summary: func(context.Context, []summaryRecord) (Summary, error) { return Summary{Rows: rows}, nil }}
	body, _, err := renderSummaryTable(t, New(props))
	if err != nil {
		t.Fatal(err)
	}
	wire, _ := advancedTableConfig(t, body)
	if strings.Contains(body, "mutated-second-cell") || !strings.Contains(body, "frozen-second-cell") || wire.Summary == nil || wire.Summary.Rows[0].Style.Properties["opacity"] != ".7" || string(wire.Summary.Rows[0].Attrs["title"]) != `"declared"` || wire.Summary.Rows[0].Cells[1].ColSpan == nil || *wire.Summary.Rows[0].Cells[1].ColSpan != 1 {
		t.Fatal("Summary reread mutable declarations after child rendering")
	}
}
