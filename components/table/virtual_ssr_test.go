package table

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"strconv"
	"testing"

	"github.com/a-h/templ"
	htmlnode "golang.org/x/net/html"
)

func virtualSSRRecords(count int) []summaryRecord {
	rows := make([]summaryRecord, count)
	for i := range rows {
		rows[i] = summaryRecord{Key: fmt.Sprintf("r-%04d", i), Amount: i}
	}
	return rows
}

func virtualSSRHas(node *htmlnode.Node, name string) bool {
	for _, attr := range node.Attr {
		if attr.Key == name {
			return true
		}
	}
	return false
}

func virtualSSRNodes(node *htmlnode.Node, predicate func(*htmlnode.Node) bool) []*htmlnode.Node {
	var found []*htmlnode.Node
	var visit func(*htmlnode.Node)
	visit = func(current *htmlnode.Node) {
		if current.Type == htmlnode.ElementNode && predicate(current) {
			found = append(found, current)
		}
		for child := current.FirstChild; child != nil; child = child.NextSibling {
			visit(child)
		}
	}
	visit(node)
	return found
}

func virtualSSRNormalRows(doc *htmlnode.Node) []*htmlnode.Node {
	return virtualSSRNodes(doc, func(node *htmlnode.Node) bool {
		return virtualSSRHas(node, "data-antgo-table-virtual-index") && virtualSSRHas(node, "data-antgo-table-row") && !virtualSSRHas(node, "data-antgo-table-virtual-extra-row")
	})
}

func TestVirtualSSRDataIndexAndSelectionPrepareOnlyTheVisibleWindow(t *testing.T) {
	props := Props[summaryRecord]{ID: "virtual-ssr-data", Virtual: true, Pagination: false,
		DataSource: virtualSSRRecords(2000), Scroll: &ScrollConfig{X: 400, Y: 120},
		RowSelection: Selection[string]{},
		Columns:      []Column[summaryRecord]{{Key: "key", DataIndex: "key", Title: content.Text("Record"), Width: 320}},
	}
	body, _, err := renderSummaryTable(t, New(props))
	if err != nil {
		t.Fatal(err)
	}
	doc := cellPropsDocument(t, body)
	rows := virtualSSRNormalRows(doc)
	if len(rows) == 0 || len(rows) >= 20 {
		t.Fatalf("120px viewport rendered %d of 2000 data rows", len(rows))
	}
	for i, row := range rows {
		if row.Data != "div" || summaryAttr(row, "data-antgo-table-virtual-index") != strconv.Itoa(i) {
			t.Fatal("virtual rows did not use the original div window", i, row.Data)
		}
	}
	bodies := virtualSSRNodes(doc, func(node *htmlnode.Node) bool { return virtualSSRHas(node, "data-antgo-table-body") })
	if len(bodies) != 1 || bodies[0].Data != "div" {
		t.Fatal("virtual body was implemented as an ordinary table body")
	}
	checkboxes := virtualSSRNodes(doc, func(node *htmlnode.Node) bool {
		return node.Data == "input" && summaryAttr(node, "type") == "checkbox"
	})
	// Count inert templates too: a full-page bank of selection controls is not a window.
	if len(checkboxes) == 0 || len(checkboxes) >= 64 {
		t.Fatalf("virtual selection prepared %d controls for %d visible rows", len(checkboxes), len(rows))
	}
}

func TestVirtualSSRGoRenderCreatesOnlyVisibleContentAndModels(t *testing.T) {
	owners := map[string]bool{}
	indices := []int{}
	props := Props[summaryRecord]{ID: "virtual-ssr-content", Virtual: true, Pagination: false,
		DataSource: virtualSSRRecords(500), Scroll: &ScrollConfig{X: 400, Y: 120},
		Columns: []Column[summaryRecord]{{Key: "note", Title: content.Text("Note"), Width: 400,
			Render: func(ctx context.Context, _ value.Value, row summaryRecord, index int) (content.Node, error) {
				role := ContentRole(ctx)
				if role.PhysicalOwner == "" || owners[role.PhysicalOwner] {
					return content.Node{}, fmt.Errorf("duplicate or empty physical content owner: %+v", role)
				}
				owners[role.PhysicalOwner] = true
				indices = append(indices, index)
				id := role.PhysicalOwner + "-input"
				return content.View(input.New(input.Props{ID: id, Bind: state.Bind(state.New(id+"-model", row.Key))})), nil
			},
		}},
	}
	renderer, err := NewRenderer("/queries/virtual-ssr-content", props, RendererConfig[summaryRecord]{Version: "test-v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, scope, err := renderSummaryTable(t, renderer.Table())
	if err != nil {
		t.Fatal(err)
	}
	rows := virtualSSRNormalRows(cellPropsDocument(t, body))
	if len(indices) != len(rows) || len(indices) == 0 || len(indices) >= 20 {
		t.Fatalf("Go Render calls %v do not match actual virtual rows %d", indices, len(rows))
	}
	for i, index := range indices {
		if index != i {
			t.Fatal("off-window Go content was prepared", indices)
		}
	}
	if count := len(scope.Models()); count == 0 || count >= 20 {
		t.Fatalf("visible Go inputs registered %d models", count)
	}
}

func TestVirtualSSRSpanClampsAtDataEndAndUsesDistinctExtraContentOwners(t *testing.T) {
	spanOwners, normalOwners := []string{}, []string{}
	marker := func(owner, key string) content.Node {
		return content.View(element.New("span", element.Props{Attrs: templ.Attributes{"data-virtual-record": key, "data-virtual-owner": owner}}, templ.Raw("rendered")))
	}
	props := Props[summaryRecord]{ID: "virtual-ssr-span", Virtual: true, Pagination: false,
		DataSource: virtualSSRRecords(50), Scroll: &ScrollConfig{X: 400, Y: 120},
		Columns: []Column[summaryRecord]{
			{Key: "span", Title: content.Text("Spanning record"), Width: 200,
				OnCell: func(_ context.Context, _ summaryRecord, index int) (CellProps, error) {
					span := 0
					if index == 0 {
						span = 70
					}
					return CellProps{RowSpan: option.Some(span)}, nil
				},
				Render: func(ctx context.Context, _ value.Value, row summaryRecord, index int) (content.Node, error) {
					if index != 0 {
						return content.Node{}, fmt.Errorf("hidden rowspan content ran for %d", index)
					}
					owner := ContentRole(ctx).PhysicalOwner
					spanOwners = append(spanOwners, owner)
					return marker(owner, row.Key), nil
				}},
			{Key: "ordinary", DataIndex: "amount", Title: content.Text("Amount"), Width: 200,
				Render: func(ctx context.Context, _ value.Value, row summaryRecord, _ int) (content.Node, error) {
					owner := ContentRole(ctx).PhysicalOwner
					normalOwners = append(normalOwners, owner)
					return marker(owner, row.Key), nil
				}},
		},
	}
	renderer, err := NewRenderer("/queries/virtual-ssr-span", props, RendererConfig[summaryRecord]{Version: "test-v1"})
	if err != nil {
		t.Fatal(err)
	}
	body, _, err := renderSummaryTable(t, renderer.Table())
	if err != nil {
		t.Fatal(err)
	}
	doc := cellPropsDocument(t, body)
	rows := virtualSSRNormalRows(doc)
	extra := virtualSSRNodes(doc, func(node *htmlnode.Node) bool { return virtualSSRHas(node, "data-antgo-table-virtual-extra-row") })
	if len(extra) != 1 || len(spanOwners) != 1 || spanOwners[0] == "" || len(normalOwners) != len(rows) {
		t.Fatalf("incorrect span content gates: normal=%d/%d extra=%d owners=%v", len(normalOwners), len(rows), len(extra), spanOwners)
	}
	for _, owner := range normalOwners {
		if owner == "" || owner == spanOwners[0] {
			t.Fatal("extra content reused an ordinary physical owner", owner)
		}
	}
}

func TestVirtualSSRPreservesOriginalTableFallbackForMissingYAndEmptyData(t *testing.T) {
	for _, empty := range []bool{false, true} {
		t.Run(fmt.Sprintf("empty=%t", empty), func(t *testing.T) {
			rows := virtualSSRRecords(3)
			scroll := &ScrollConfig{X: 320}
			if empty {
				rows = nil
				scroll.Y = 120
			}
			body, _, err := renderSummaryTable(t, New(Props[summaryRecord]{ID: "virtual-ssr-fallback", Virtual: true, Pagination: false, DataSource: rows, Scroll: scroll, Columns: []Column[summaryRecord]{{Key: "key", DataIndex: "key", Width: 320}}}))
			if err != nil {
				t.Fatal(err)
			}
			doc := cellPropsDocument(t, body)
			bodies := virtualSSRNodes(doc, func(node *htmlnode.Node) bool { return virtualSSRHas(node, "data-antgo-table-body") })
			if len(bodies) != 1 || bodies[0].Data != "tbody" || len(virtualSSRNormalRows(doc)) != 0 {
				t.Fatal("the original ordinary-body fallback was replaced by a Grid")
			}
		})
	}
}
