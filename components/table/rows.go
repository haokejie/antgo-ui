package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
)

type captureContent func(string, Role, templ.Component) (templ.Component, error)

func prepareRows[T any](ctx context.Context, p Props[T], id string, initial initialView, columns map[string]Column[T], records map[string]T, checkboxes map[string]templ.Component, capture captureContent, expansion expandableSource[T]) ([]rowView, []map[string]any, []map[string]any, error) {
	selection, err := selectionContents[T](p.RowSelection)
	if err != nil {
		return nil, nil, nil, err
	}
	var renderSelection func(context.Context, bool, T, int, content.Node) (content.Node, error)
	if selection != nil {
		renderSelection = selection.tableSelectionCell()
	}
	rows := []rowView{}
	cells := []map[string]any{}
	expanded := []map[string]any{}
	for _, row := range initial.Plan.FlatRows {
		record, ok := records[keyToken(row.Key)]
		if !ok {
			return nil, nil, nil, fmt.Errorf("table: source plan contains unknown row")
		}
		rv := rowView{Key: string(row.Key), Canonical: rowHash(row.Key), Indent: row.Indent, Index: row.Index, RenderIndex: row.RenderIndex, Expanded: row.Expanded, ExpandedMounted: row.ExpandedMounted, Icon: row.Icon}
		found := false
		for _, native := range initial.Presentation.Body {
			if keyToken(native.Key) == keyToken(row.Key) {
				rv.Native, found = native, true
				break
			}
		}
		if !found {
			return nil, nil, nil, fmt.Errorf("table: missing native row presentation")
		}

		for index, column := range initial.Plan.LeafColumns {
			var native nativePresentedCell
			found := false
			for _, cell := range rv.Native.Cells {
				if cell.ColumnIndex == index {
					native, found = cell, true
					break
				}
			}
			if !found {
				return nil, nil, nil, fmt.Errorf("table: missing native cell presentation")
			}
			var customSelection templ.Component
			if column.Kind == "selection" && renderSelection != nil {
				var source map[string]any
				customSelection, source, err = prepareSelectionCell(ctx, id, row, record, column.Key, index, native.SelectionRender, native.Visible, false, true, renderSelection, capture)
				if err != nil {
					return nil, nil, nil, err
				}
				if source != nil {
					cells = append(cells, source)
				}
			}
			if !native.Visible {
				continue
			}
			cell := cellView{Column: column.Key, Selection: column.Kind == "selection", Expand: column.Kind == "expand", Index: index}
			cell.Native = native

			if cell.Selection {
				if renderSelection != nil {
					cell.Content = customSelection
				} else {
					cell.Content = checkboxes[keyToken(row.Key)]
				}
			} else if cell.Expand {
				cell.Icon = row.Icon
			} else if column.Kind != "placeholder" {
				prepared, source, err := prepareDataCell(ctx, id, initial.Cells, columns, record, row, column.Key, index, false, capture)
				if err != nil {
					return nil, nil, nil, err
				}
				cell.Text, cell.Content = prepared.Text, prepared.Content
				if source != nil {
					cells = append(cells, source)
				}
			}
			if initial.Plan.Expansion.Type == "nest" && index == row.ExpandIconColumnIndex {
				cell.Nest = true
				cell.Icon = row.Icon
				cell.PaddingLeft = row.PaddingLeft
			}
			rv.Cells = append(rv.Cells, cell)
		}
		if (expansion != nil || p.Components.ExpandIcon != nil) && rv.Icon != nil {
			for _, cell := range rv.Cells {
				if cell.Icon != nil && cell.Native.Visible {
					if err := prepareExpandIcon(ctx, id, p.Components, expansion, &rv, record, row); err != nil {
						return nil, nil, nil, err
					}
					break
				}
			}
		}
		if initial.Plan.Expansion.Type == "row" && row.ExpandedMounted {
			if expansion == nil {
				return nil, nil, nil, fmt.Errorf("table: missing typed expanded row source")
			}
			role := Role{Owner: id, RowKey: string(row.Key), Part: "expanded", RowIndex: row.Index, Indent: row.Indent + 1}
			node, err := expansion.tableExpanded(context.WithValue(control.WithoutField(ctx), roleKey{}, role), record, row.Index, row.Indent+1, row.Expanded)
			if err != nil {
				return nil, nil, nil, err
			}
			name := "expanded-" + rowHash(row.Key)
			body, err := capture(name, role, contents.Render(node, nil))
			if err != nil {
				return nil, nil, nil, err
			}
			rv.Detail = body
			rv.DetailClass = expansion.tableExpandedClass(record, row.Index, row.Indent+1)
			expanded = append(expanded, map[string]any{"row": row.Key, "source": name})
		}
		rows = append(rows, rv)
	}
	return rows, cells, expanded, nil
}

func prepareExpandIcon[T any](ctx context.Context, id string, components Components, source expandableSource[T], out *rowView, record T, row nativeFlatRow) error {
	role := Role{Owner: id, RowKey: out.Key, Part: "expand-icon", RowIndex: row.Index, Indent: row.Indent}
	ctx = context.WithValue(control.WithoutField(ctx), roleKey{}, role)
	var node content.Node
	var err error
	if components.ExpandIcon != nil {
		node, err = components.ExpandIcon(ctx, ExpandIconInfo[any]{Type: "row", Record: record, Expanded: row.Expanded, Expandable: row.Expandable, Index: row.Index, Indent: row.Indent})
	} else {
		node, err = source.tableExpandIcon(ctx, ExpandIconInfo[T]{Type: "row", Record: record, Expanded: row.Expanded, Expandable: row.Expandable, Index: row.Index, Indent: row.Indent})
	}
	if err != nil {
		return err
	}
	if node.IsSet() {
		out.IconContent = contents.Render(node, nil)
	}
	return nil
}

// Ordinary and virtual data cells share source lookup and one Go render/capture.
func prepareDataCell[T any](ctx context.Context, id string, projections []plannedCell, columns map[string]Column[T], record T, row nativeFlatRow, column string, index int, extra bool, capture captureContent) (cellView, map[string]any, error) {
	cell := cellView{Column: column, Index: index}
	col, ok := columns[column]
	if !ok {
		return cell, nil, fmt.Errorf("table: unknown source column %q", column)
	}
	var projected *plannedCell
	for i := range projections {
		if keyToken(projections[i].Row) == keyToken(row.Key) && projections[i].Column == column {
			projected = &projections[i]
			break
		}
	}
	if projected == nil {
		return cell, nil, fmt.Errorf("table: missing source cell projection")
	}
	cell.Text = projected.Text
	if col.Render == nil {
		return cell, nil, nil
	}
	part, physical, sourcePart := "cell", "cell", "cell"
	if extra {
		part, physical, sourcePart = "cell-extra", "extra-cell", "cell-extra"
	}
	role := Role{Owner: id, RowKey: string(row.Key), ColumnKey: column,
		PhysicalOwner: id + "-row-" + rowHash(row.Key) + "-" + physical + "-" + shortKey([]byte(column)),
		CellIndex:     index, Part: part, RowIndex: row.RenderIndex, Indent: row.Indent}
	node, err := col.Render(context.WithValue(control.WithoutField(ctx), roleKey{}, role), projected.Value, record, row.RenderIndex)
	if err != nil {
		return cell, nil, err
	}
	name := sourcePart + "-" + rowHash(row.Key) + "-" + shortKey([]byte(column))
	body, err := capture(name, role, contents.Render(node, nil))
	if err != nil {
		return cell, nil, err
	}
	cell.Content = body
	return cell, map[string]any{"row": json.RawMessage(row.Key), "column": column, "source": name}, nil
}
