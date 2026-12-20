package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"strconv"
	"strings"

	"github.com/a-h/templ"
)

type nativeVirtualElement struct {
	Component, ClassName, Style string
	Attrs                       templ.Attributes
}

func (element nativeVirtualElement) attributes() templ.Attributes {
	attrs := presentedAttributes(element.Attrs)
	if element.ClassName != "" {
		attrs["class"] = element.ClassName
	}
	return attrs
}

type nativeVirtualCell struct {
	nativeVirtualElement
	ColumnKey, Kind               string
	ColumnIndex, ColSpan, RowSpan int
	DomPresent, ContentRequired   bool
	SelectionRender               *nativeSelectionRender
	Append                        *struct {
		PaddingLeft string
		Icon        *nativeIcon
	}
}

type nativeVirtualExpanded struct {
	Row, Cell       nativeVirtualElement
	ContentRequired bool
}

func (r virtualRowView) expandedAttributes() templ.Attributes {
	attrs := r.Native.Expanded.Row.attributes()
	attrs["class"] = templ.Classes(r.Native.Expanded.Row.ClassName, r.Row.DetailClass).String()
	return attrs
}

type nativeVirtualRow struct {
	Key                        json.RawMessage
	Index, RenderIndex, Indent int
	Extra                      bool
	Wrapper                    *nativeVirtualElement
	Row                        nativeVirtualElement
	Cells                      []nativeVirtualCell
	Expanded                   *nativeVirtualExpanded
}

type nativeVirtualScrollbar struct {
	Root, Thumb *nativeVirtualElement
}

type nativeVirtual struct {
	BodyKind                     string
	ScrollX, ScrollY, ItemHeight float64
	ColumnsOffset                []float64
	LeafColumns                  []nativeLeaf
	Range, RenderContext         json.RawMessage
	Root, Holder, Filler, Inner  *nativeVirtualElement
	Rows, ExtraRows              []nativeVirtualRow
	Scrollbars                   struct {
		Vertical, Horizontal *nativeVirtualScrollbar
	}
}

type virtualCellView struct {
	Native nativeVirtualCell
	Cell   cellView
	Part   string
}

type virtualRowView struct {
	Native nativeVirtualRow
	Row    rowView
	Part   string
	Cells  []virtualCellView
	Detail templ.Component
}

type virtualView struct {
	Native          nativeVirtual
	Rows, ExtraRows []virtualRowView
}

func virtualRowPart(row nativeVirtualRow) string {
	part := "row-"
	if row.Extra {
		part = "extra-"
	}
	return part + rowHash(row.Key)
}

func prepareVirtualRows[T any](ctx context.Context, p Props[T], id string, native nativeVirtual, initial initialView, columns map[string]Column[T], records map[string]T, choices map[string]templ.Component, capture captureContent, expansion expandableSource[T]) (virtualView, []map[string]any, []map[string]any, error) {
	selection, err := selectionContents[T](p.RowSelection)
	if err != nil {
		return virtualView{}, nil, nil, err
	}
	var renderSelection func(context.Context, bool, T, int, content.Node) (content.Node, error)
	if selection != nil {
		renderSelection = selection.tableSelectionCell()
	}
	view := virtualView{Native: native}
	if native.BodyKind != "virtual" {
		return view, nil, nil, fmt.Errorf("table: virtual rows require the original Grid body")
	}
	for _, shell := range []*nativeVirtualElement{native.Root, native.Holder, native.Filler, native.Inner} {
		if shell == nil || shell.Component != "div" {
			return view, nil, nil, fmt.Errorf("table: incomplete virtual body shell")
		}
	}
	for _, bar := range []*nativeVirtualScrollbar{native.Scrollbars.Vertical, native.Scrollbars.Horizontal} {
		if bar != nil && (bar.Root == nil || bar.Thumb == nil || bar.Root.Component != "div" || bar.Thumb.Component != "div") {
			return view, nil, nil, fmt.Errorf("table: incomplete virtual scrollbar plan")
		}
	}
	projections := indexCells(initial.Cells)
	base := make(map[string]nativeFlatRow, len(initial.Plan.FlatRows))
	for _, row := range initial.Plan.FlatRows {
		base[keyToken(row.Key)] = row
	}
	cells, expanded := []map[string]any{}, []map[string]any{}
	prepare := func(rows []nativeVirtualRow) ([]virtualRowView, error) {
		result := make([]virtualRowView, 0, len(rows))
		for _, row := range rows {
			key := keyToken(row.Key)
			record, ok := records[key]
			if !ok {
				return nil, fmt.Errorf("table: virtual plan contains an unknown record")
			}
			flat, ok := base[key]
			if !ok {
				return nil, fmt.Errorf("table: virtual plan contains an unknown flattened row")
			}
			if row.Row.Component != "div" || (row.Wrapper != nil && row.Wrapper.Component != "div") {
				return nil, fmt.Errorf("table: unsupported virtual row element")
			}
			if row.Expanded != nil && (row.Wrapper == nil || row.Expanded.Row.Component != "div" || row.Expanded.Cell.Component != "div") {
				return nil, fmt.Errorf("table: incomplete virtual expanded row plan")
			}
			flat.Index, flat.RenderIndex, flat.Indent = row.Index, row.RenderIndex, row.Indent
			rv := virtualRowView{Native: row, Part: virtualRowPart(row), Row: rowView{Key: string(row.Key), Canonical: rowHash(row.Key), Index: row.Index, RenderIndex: row.RenderIndex, Indent: row.Indent, Icon: flat.Icon}}
			for _, source := range row.Cells {
				if !source.DomPresent {
					continue
				}
				if source.Component != "div" {
					return nil, fmt.Errorf("table: unsupported virtual cell element")
				}
				cell := cellView{Column: source.ColumnKey, Index: source.ColumnIndex, Selection: source.Kind == "selection", Expand: source.Kind == "expand"}
				if source.Append != nil {
					cell.Nest, cell.PaddingLeft, cell.Icon = true, source.Append.PaddingLeft, source.Append.Icon
				}
				var customSelection templ.Component
				if source.Kind == "selection" && renderSelection != nil {
					var declaration map[string]any
					var err error
					customSelection, declaration, err = prepareSelectionCell(ctx, id, flat, record, source.ColumnKey, source.ColumnIndex, source.SelectionRender, source.ContentRequired, row.Extra, false, renderSelection, capture)
					if err != nil {
						return nil, err
					}
					if declaration != nil {
						cells = append(cells, declaration)
					}
				}
				if source.ContentRequired {
					switch source.Kind {
					case "selection":
						if renderSelection != nil {
							cell.Content = customSelection
						} else {
							cell.Content = choices[key]
						}
						if cell.Content == nil {
							return nil, fmt.Errorf("table: missing visible virtual selection control")
						}
					case "expand":
						cell.Icon = flat.Icon
					case "data":
						data, declaration, err := prepareDataCell(ctx, id, projections[cellKey{key, source.ColumnKey}], columns, record, flat, source.ColumnKey, source.ColumnIndex, row.Extra, capture)
						if err != nil {
							return nil, err
						}
						cell.Text, cell.Content = data.Text, data.Content
						if declaration != nil {
							cells = append(cells, declaration)
						}
					case "placeholder":
					default:
						return nil, fmt.Errorf("table: unsupported virtual column kind %q", source.Kind)
					}
				}
				rv.Cells = append(rv.Cells, virtualCellView{Native: source, Cell: cell, Part: rv.Part + "-cell-" + strconv.Itoa(source.ColumnIndex)})
			}
			if expansion != nil || p.Components.ExpandIcon != nil {
				for _, cell := range rv.Cells {
					if cell.Cell.Icon != nil {
						if err := prepareExpandIcon(ctx, id, p.Components, expansion, &rv.Row, record, flat); err != nil {
							return nil, err
						}
						break
					}
				}
				if row.Expanded != nil && expansion != nil {
					rv.Row.DetailClass = expansion.tableExpandedClass(record, row.Index, row.Indent+1)
				}
			}
			if row.Expanded != nil && row.Expanded.ContentRequired {
				if expansion == nil {
					return nil, fmt.Errorf("table: missing typed virtual expanded row source")
				}
				role := Role{Owner: id, RowKey: string(row.Key), Part: "expanded", RowIndex: row.Index, Indent: row.Indent + 1, PhysicalOwner: id + "-row-" + rowHash(row.Key) + "-expanded"}
				node, err := expansion.tableExpanded(context.WithValue(control.WithoutField(ctx), roleKey{}, role), record, row.Index, row.Indent+1, flat.Expanded)
				if err != nil {
					return nil, err
				}
				name := "expanded-" + rowHash(row.Key)
				rv.Detail, err = capture(name, role, contents.Render(node, nil))
				if err != nil {
					return nil, err
				}
				expanded = append(expanded, map[string]any{"row": row.Key, "source": name})
			}
			result = append(result, rv)
		}
		return result, nil
	}
	view.Rows, err = prepare(native.Rows)
	if err != nil {
		return view, nil, nil, err
	}
	view.ExtraRows, err = prepare(native.ExtraRows)
	if err != nil {
		return view, nil, nil, err
	}
	return view, cells, expanded, nil
}

// Geometry stays in the same nonce-managed layout sheet as the ordinary body.
// The declarations have already been serialized by the fixed-source TS plan.
func virtualCSS(id string, native nativeVirtual) string {
	var css strings.Builder
	root := "[id=\"" + semanticstyles.Quote(id) + "\"] "
	owner := "[data-antgo-table-geometry-owner=\"" + semanticstyles.Quote(id) + "\"]"
	write := func(part, style string) {
		if style != "" {
			css.WriteString(root + "[data-antgo-table-virtual-part=\"" + semanticstyles.Quote(part) + "\"]" + owner + "{" + style + "}")
		}
	}
	for _, shell := range []struct {
		part string
		node *nativeVirtualElement
	}{{"root", native.Root}, {"holder", native.Holder}, {"filler", native.Filler}, {"inner", native.Inner}} {
		if shell.node != nil {
			write(shell.part, shell.node.Style)
		}
	}
	for _, row := range append(append([]nativeVirtualRow{}, native.Rows...), native.ExtraRows...) {
		part := virtualRowPart(row)
		write(part, row.Row.Style)
		if row.Wrapper != nil {
			write(part+"-wrapper", row.Wrapper.Style)
		}
		for _, cell := range row.Cells {
			if !cell.DomPresent {
				continue
			}
			cellPart := part + "-cell-" + strconv.Itoa(cell.ColumnIndex)
			write(cellPart, cell.Style)
			if cell.Append != nil && cell.Append.PaddingLeft != "" {
				write(cellPart+"-indent", "padding-left:"+cell.Append.PaddingLeft+";")
			}
		}
		if row.Expanded != nil {
			write(part+"-expanded", row.Expanded.Row.Style)
			write(part+"-expanded-cell", row.Expanded.Cell.Style)
		}
	}
	for _, bar := range []struct {
		name string
		plan *nativeVirtualScrollbar
	}{{"vertical", native.Scrollbars.Vertical}, {"horizontal", native.Scrollbars.Horizontal}} {
		if bar.plan != nil {
			if bar.plan.Root != nil {
				write("bar-"+bar.name, bar.plan.Root.Style)
			}
			if bar.plan.Thumb != nil {
				write("bar-"+bar.name+"-thumb", bar.plan.Thumb.Style)
			}
		}
	}
	return css.String()
}
