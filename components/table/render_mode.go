package table

import (
	"fmt"
	"maps"

	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/rendering"
)

// Go callbacks and row controls need the actual row projection, including its
// order, page and cell coordinates. Never substitute data for a Go callback.
func initialMode[T any](p Props[T], inherited rendering.Mode, columns map[string]Column[T], count int) (rendering.Mode, error) {
	supported := p.renderer == nil && p.RowSelection == nil && p.Expandable == nil &&
		p.Title == nil && p.Footer == nil && p.Summary == nil && p.OnRow == nil &&
		p.OnHeaderRow == nil && !p.Components.custom()
	if _, dynamic, err := rowClassSource[T](p.RowClassName); err != nil {
		return "", err
	} else if dynamic != nil {
		supported = false
	}
	for _, c := range columns {
		if c.Render != nil || c.OnCell != nil || c.OnHeaderCell != nil || c.Responsive != nil {
			supported = false
		}
	}
	policy := render.ServerOnly
	if supported {
		policy = render.CollectionMode(count, p.Virtual)
	}
	mode, err := render.ResolveMode(p.RenderMode, inherited, policy)
	if err != nil {
		return "", fmt.Errorf("table: %w (Go row content, selection, expansion and Renderer require Server)", err)
	}
	return mode, nil
}

// Header controls still need Go slots. Their planner sees only column metadata
// and the pagination total. The real rows are serialized once for the client.
func headerConfig(wire map[string]any, count int) map[string]any {
	shell := maps.Clone(wire)
	shell["rows"] = []nativeRow{}
	if page, ok := wire["pagination"].(map[string]any); ok {
		pager := maps.Clone(page)
		if _, exists := pager["total"]; !exists {
			pager["total"] = count
		}
		shell["pagination"] = pager
	}
	return shell
}

// Flat data columns need only stable header hosts. The browser's normal
// paintPresentationHeaders and paintNativeLayout fill in measured geometry.
func plainHeader[T any](p Props[T], columns []map[string]any, titles map[string]Column[T], scroll *ScrollConfig, initial *initialView) bool {
	if p.Sticky != nil || p.Pagination != false || len(columns) == 0 {
		return false
	}
	var header nativePresentedRow
	leaves := make([]nativeLeaf, 0, len(columns))
	for i, wire := range columns {
		key := wire["key"].(string)
		col := titles[key]
		if len(col.Children) != 0 || col.Hidden || col.Sorter.IsSet() || col.ColSpan.IsSet() || col.RowSpan.IsSet() || col.Filters != nil || col.OnFilter.IsSet() || col.FilterDropdown.IsSet() || col.RenderFilterDropdown != nil || col.FilterIcon.IsSet() || col.RenderFilterIcon != nil {
			return false
		}
		leaves = append(leaves, nativeLeaf{Kind: "data", Key: key})
		header.Cells = append(header.Cells, nativePresentedCell{ColumnKey: key, ColumnIndex: i, Component: "th", Visible: true, Kind: "data", ColSpan: 1, RowSpan: 1})
	}
	initial.Plan.LeafColumns = leaves
	if p.ShowHeader.Or(true) {
		initial.Presentation.Header = []nativePresentedRow{header}
	}
	initial.SerializedLayout.FixHeader = scroll != nil && scroll.Y != nil
	initial.SerializedLayout.MeasureColumnWidth = !p.Virtual && scroll != nil && (scroll.X != nil || scroll.Y != nil)
	return true
}
