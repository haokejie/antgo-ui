package table

import (
	"context"
	"fmt"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/render"
)

// Resolve visibility once. Capture Go titles in declaration order, including
// grouped headers, so that generated IDs and callback order stay stable.
func captureTitles[T any](id string, columns []map[string]any, titles map[string]Column[T], headers []nativePresentedRow, capture captureContent) (map[string]templ.Component, error) {
	visible := make(map[string]Role, len(titles))
	for _, row := range headers {
		for _, cell := range row.Cells {
			if !cell.Visible {
				continue
			}
			key := cell.ColumnKey
			visible[key] = Role{Owner: id, ColumnKey: key, Part: "header", RowIndex: row.Index, CellIndex: cell.ColumnIndex, PhysicalOwner: fmt.Sprintf("%s-header-%d-cell-%s", id, row.Index, shortKey([]byte(key)))}
		}
	}
	nodes := make(map[string]templ.Component, len(visible))
	var visit func([]map[string]any) error
	visit = func(cols []map[string]any) error {
		for _, column := range cols {
			key := column["key"].(string)
			if role, ok := visible[key]; ok {
				node, err := capture(column["title"].(string), role, contents.Render(titles[key].Title, nil))
				if err != nil {
					return err
				}
				nodes[key] = node
			}
			if sub, ok := column["children"].([]map[string]any); ok {
				if err := visit(sub); err != nil {
					return err
				}
			}
		}
		return nil
	}
	if err := visit(columns); err != nil {
		return nil, err
	}
	return nodes, nil
}

type headerBuilder[T any] struct {
	id, prefix, sortable string
	scope                *render.Scope
	props                *Props[T]
	columns              map[string]Column[T]
	titles               map[string]templ.Component
	expansion            expandableSource[T]
	checkbox             templ.Component
	customSelectionTitle bool
	capture              captureContent
}

func (b headerBuilder[T]) render(ctx context.Context, initial *initialView) ([][]headerView, error) {
	leafKinds := make(map[string]string, len(initial.Plan.LeafColumns))
	for _, leaf := range initial.Plan.LeafColumns {
		leafKinds[leaf.Key] = leaf.Kind
	}
	sortOrders := make(map[string]string, len(initial.Plan.SortStates))
	for _, state := range initial.Plan.SortStates {
		if state.SortOrder != nil {
			sortOrders[state.Key] = *state.SortOrder
		}
	}
	headers := make([][]headerView, 0, len(initial.Presentation.Header))
	for headerIndex, line := range initial.Presentation.Header {
		r := make([]headerView, 0, len(line.Cells))
		for headerCellIndex, native := range line.Cells {
			v := headerView{PresentationPosition: fmt.Sprintf("header-%d-cell-%d", headerIndex, native.ColumnIndex), Native: native, Key: native.ColumnKey, Content: b.titles[native.ColumnKey], Position: fmt.Sprintf("%d-%d", headerIndex, headerCellIndex)}
			if col, ok := b.columns[native.ColumnKey]; ok {
				v.Sortable = col.Sorter.IsSet()
				tip := initial.SorterTips[native.ColumnKey]
				v.ShowUp, v.ShowDown = tip.Up, tip.Down
				v.SortOrder = sortOrders[native.ColumnKey]
				if v.Sortable && b.props.ShowHeader.Or(true) && native.Visible {
					if b.sortable != "" {
						if v.Native.Attrs == nil {
							v.Native.Attrs = templ.Attributes{}
						}
						v.Native.Attrs["aria-description"] = b.sortable
					}
					if col.SortIcon != nil {
						if err := b.sortIcons(&v, headerIndex, col.SortIcon); err != nil {
							return nil, err
						}
					}
					declared := col.ShowSorterTooltip
					if declared == nil {
						declared = b.props.ShowSorterTooltip
					}
					var e error
					v.Sorter, e = prepareSorter(b.id, b.prefix, b.props.PopupContainer, v, tip, declared)
					if e != nil {
						return nil, e
					}
				}
				if b.props.ShowHeader.Or(true) && native.Visible {
					filter, e := columnFilter(ctx, b.id, b.prefix, native.ColumnKey, b.props.RootClass, b.props.PopupContainer, col, initial.Plan.FilterDropdowns)
					if e != nil {
						return nil, e
					}
					if filter != nil {
						filter, e = b.capture("filter-"+shortKey([]byte(native.ColumnKey)), Role{Owner: b.id, ColumnKey: native.ColumnKey, Part: "filter"}, filter)
						if e != nil {
							return nil, e
						}
						v.Filter = filter
					}
				}
			}
			switch leafKinds[native.ColumnKey] {
			case "expand":
				if b.expansion != nil {
					body, err := prepareExpandTitle(ctx, b.id, b.props.Components, b.expansion, initial.Plan.Expansion.All)
					if err != nil {
						return nil, err
					}
					v.Content, err = b.capture("expand-title", Role{Owner: b.id, Part: "expand-title"}, body)
					if err != nil {
						return nil, err
					}
				}
			case "selection":
				v.Content = b.checkbox
				if initial.Plan.Selection != nil && initial.Plan.Selection.Header.Hidden && !b.customSelectionTitle {
					v.Content = templ.NopComponent
				}
			}
			r = append(r, v)
		}
		headers = append(headers, r)
	}
	return headers, nil
}

func (b headerBuilder[T]) sortIcons(v *headerView, headerIndex int, iconFor func(SortOrder) content.Node) error {
	v.SortIconKey = "sort-icon-" + shortKey([]byte(v.Key))
	for _, order := range []SortOrder{NoSort, Ascend, Descend} {
		name := v.SortIconKey + "-" + string(order)
		role := Role{Owner: b.id, ColumnKey: v.Key, Part: "sort-icon", SortOrder: order, PhysicalOwner: b.id + "-" + name, CellIndex: v.Native.ColumnIndex, RowIndex: headerIndex}
		node := iconFor(order)
		icon := sortIconState(string(order), contents.Render(node, nil))
		var finish func()
		if string(order) != v.SortOrder {
			finish = b.scope.DeferStyles()
		}
		content, err := b.capture(name, role, icon)
		if finish != nil {
			finish()
		}
		if err != nil {
			return err
		}
		if string(order) == v.SortOrder {
			v.SortIcon = content
		}
	}
	return nil
}
