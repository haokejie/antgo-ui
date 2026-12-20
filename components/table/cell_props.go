package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"reflect"
	"slices"
	"strconv"
	"strings"
)

type RowProps struct {
	Class   string
	Style   semantic.Style
	Attrs   templ.Attributes
	OnClick event.Binding[event.DOMEvent]
	Events  event.DOMEvents
}

type CellProps struct {
	Class            string
	Style            semantic.Style
	Attrs            templ.Attributes
	OnClick          event.Binding[event.DOMEvent]
	Events           event.DOMEvents
	ColSpan, RowSpan option.Value[int]
}

func nativeScalarAttrs(kind string, attrs templ.Attributes, reserved ...string) (templ.Attributes, error) {
	if err := render.Attributes(attrs, append([]string{"class", "style"}, reserved...)...); err != nil {
		return nil, err
	}
	native, err := render.NativeAttributes(attrs)
	if err != nil {
		return nil, err
	}
	out := templ.Attributes{}
	for name, v := range native {
		if choice, ok := v.(templ.KeyValue[string, bool]); ok {
			if choice.Value {
				out[name] = choice.Key
			}
			continue
		}
		value := reflect.ValueOf(v)
		for value.IsValid() && value.Kind() == reflect.Pointer {
			if value.IsNil() {
				value = reflect.Value{}
				break
			}
			value = value.Elem()
		}
		if !value.IsValid() {
			continue
		}
		switch value.Kind() {
		case reflect.String:
			out[name] = value.String()
		case reflect.Bool:
			out[name] = value.Bool()
		case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
			out[name] = strconv.FormatInt(value.Int(), 10)
		case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
			out[name] = strconv.FormatUint(value.Uint(), 10)
		case reflect.Float32, reflect.Float64:
			out[name] = strconv.FormatFloat(value.Float(), 'g', -1, value.Type().Bits())
		default:
			return nil, fmt.Errorf("table: %s attribute %q requires a native scalar", kind, name)
		}
	}
	return out, nil
}

type preparedElementProps struct {
	wire     protocol.TableElementProps
	declared map[string]CellProps
	roles    map[string]Role
}

type nativePresentedCell struct {
	ColumnKey, Component, ClassName, Style, Kind string
	ColumnIndex, ColSpan, RowSpan                int
	Visible                                      bool
	SelectionRender                              *nativeSelectionRender
	Attrs                                        templ.Attributes
}
type nativePresentedRow struct {
	Key              json.RawMessage
	Index, Indent    int
	ClassName, Style string
	Attrs            templ.Attributes
	Cells            []nativePresentedCell
}
type nativePresentation struct{ Body, Header []nativePresentedRow }

type presentationIndex struct {
	body   map[string]*nativePresentedRow
	header map[int]*nativePresentedRow
}

func (plan nativePresentation) index() presentationIndex {
	rows := presentationIndex{
		body:   make(map[string]*nativePresentedRow, len(plan.Body)),
		header: make(map[int]*nativePresentedRow, len(plan.Header)),
	}
	for i := range plan.Body {
		row := &plan.Body[i]
		rows.body[keyToken(row.Key)] = row
	}
	for i := range plan.Header {
		row := &plan.Header[i]
		rows.header[row.Index] = row
	}
	return rows
}

func (p *preparedElementProps) bindVisible(ctx context.Context, plan presentationIndex) error {
	bindRow := func(identity string, native *nativePresentedRow, props *protocol.TableNativeProps, cells []protocol.TableCellProps) error {
		if err := p.bind(ctx, identity, props); err != nil || len(cells) == 0 {
			return err
		}
		visible := make(map[string]bool, len(native.Cells))
		for _, cell := range native.Cells {
			if cell.Visible {
				visible[cell.ColumnKey] = true
			}
		}
		for i := range cells {
			cell := &cells[i]
			if visible[cell.Column] {
				if err := p.bind(ctx, identity+"/"+cell.Column, &cell.Props); err != nil {
					return err
				}
			}
		}
		return nil
	}
	for i := range p.wire.Body {
		row := &p.wire.Body[i]
		if native := plan.body[keyToken(row.Row)]; native != nil {
			if err := bindRow("row-"+rowHash(row.Row), native, &row.Props, row.Cells); err != nil {
				return err
			}
		}
	}
	for i := range p.wire.Header {
		row := &p.wire.Header[i]
		if native := plan.header[row.Index]; native != nil {
			if err := bindRow(fmt.Sprintf("header-%d", row.Index), native, &row.Props, row.Cells); err != nil {
				return err
			}
		}
	}
	return nil
}

func presentedAttributes(attrs templ.Attributes) templ.Attributes {
	out := templ.Attributes{}
	for name, value := range attrs {
		if value != nil {
			out[name] = value
		}
	}
	return out
}

func (c nativePresentedCell) attributes() templ.Attributes {
	attrs := presentedAttributes(c.Attrs)
	if c.ColSpan != 1 {
		attrs["colspan"] = strconv.Itoa(c.ColSpan)
	}
	if c.RowSpan != 1 {
		attrs["rowspan"] = strconv.Itoa(c.RowSpan)
	}
	return attrs
}

func presentationCSS(id string, p nativePresentation) string {
	var css strings.Builder
	root := "[id=\"" + semanticstyles.Quote(id) + "\"] "
	for _, part := range []struct {
		name string
		rows []nativePresentedRow
	}{{"body", p.Body}, {"header", p.Header}} {
		for _, row := range part.rows {
			position := fmt.Sprintf("%s-%d", part.name, row.Index)
			write := func(position, style string) {
				if style != "" {
					css.WriteString(root + "[data-antgo-table-present=\"" + position + "\"][data-antgo-table-geometry-owner=\"" + semanticstyles.Quote(id) + "\"]{" + style + "}")
				}
			}
			write(position, row.Style)
			for _, cell := range row.Cells {
				if cell.Visible {
					write(fmt.Sprintf("%s-cell-%d", position, cell.ColumnIndex), cell.Style)
				}
			}
		}
	}
	return css.String()
}

func emptyNativeProps() protocol.TableNativeProps {
	return protocol.TableNativeProps{Attrs: map[string]json.RawMessage{}, Events: []protocol.DOMListener{}}
}

func rowCellProps(p RowProps) CellProps {
	return CellProps{Class: p.Class, Style: p.Style, Attrs: p.Attrs, OnClick: p.OnClick, Events: p.Events}
}

func (p *preparedElementProps) add(key string, role Role, declared CellProps) (protocol.TableNativeProps, error) {
	declared.Style, declared.Attrs, declared.Events = maps.Clone(declared.Style), maps.Clone(declared.Attrs), slices.Clone(declared.Events)
	attrs, err := nativeScalarAttrs(role.Part, declared.Attrs, "colspan", "rowspan")
	if err != nil {
		return protocol.TableNativeProps{}, err
	}
	declared.Attrs = attrs
	out := emptyNativeProps()
	out.ClassName = declared.Class
	for name, value := range attrs {
		raw, err := json.Marshal(value)
		if err != nil {
			return out, err
		}
		out.Attrs[name] = raw
	}
	if declared.Style != nil {
		if err := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"root": declared.Style}}, "root"); err != nil {
			return out, err
		}
		style := semanticstyles.OrderedStyle("root", declared.Style)
		out.Style = &style
	}
	out.ColSpan, err = declaredSpan("CellProps", declared.ColSpan)
	if err != nil {
		return out, err
	}
	out.RowSpan, err = declaredSpan("CellProps", declared.RowSpan)
	if err != nil {
		return out, err
	}
	p.declared[key], p.roles[key] = declared, role
	return out, nil
}

func rowClassSource[T any](declared any) (string, func(context.Context, T, int, int) (string, error), error) {
	switch value := declared.(type) {
	case nil:
		return "", nil, nil
	case string:
		return value, nil, nil
	case func(context.Context, T, int, int) (string, error):
		if value == nil {
			return "", nil, fmt.Errorf("table: RowClassName callback cannot be nil")
		}
		return "", value, nil
	default:
		return "", nil, fmt.Errorf("table: RowClassName requires string or typed callback")
	}
}

func prepareElementProps[T any](ctx context.Context, props Props[T], id string, initial initialView, columns map[string]Column[T], records map[string]T, checkboxes map[string]templ.Component) (*preparedElementProps, error) {
	p := &preparedElementProps{wire: protocol.TableElementProps{OnRow: props.OnRow != nil, OnHeaderRow: props.OnHeaderRow != nil, Body: []protocol.TableBodyProps{}, Header: []protocol.TableHeaderProps{}}, declared: map[string]CellProps{}, roles: map[string]Role{}}
	static, rowClass, err := rowClassSource[T](props.RowClassName)
	if err != nil {
		return nil, err
	}
	selectionOnCell, err := selectionCellProps(props)
	if err != nil {
		return nil, err
	}
	p.wire.RowClassName, p.wire.RowClassCallback = static, rowClass != nil
	p.wire.DynamicRows = props.OnRow != nil || rowClass != nil || selectionOnCell != nil
	for _, leaf := range initial.Plan.LeafColumns {
		if column, ok := columns[leaf.Key]; ok {
			p.wire.DynamicRows = p.wire.DynamicRows || column.OnCell != nil
		}
	}
	for _, row := range initial.Plan.FlatRows {
		var record T
		if err := json.Unmarshal(row.Record, &record); err != nil {
			return nil, err
		}
		records[keyToken(row.Key)] = record
	}
	rows := initial.Plan.FlatRows
	if initial.VirtualBody {
		// The virtual list resolves row properties only for its own window.
		rows = nil
	}
	for _, row := range rows {
		record, ok := records[keyToken(row.Key)]
		if !ok {
			return nil, fmt.Errorf("table: unknown property row")
		}
		identity := "row-" + rowHash(row.Key)
		role := Role{Owner: id, PhysicalOwner: id + "-" + identity, RowKey: string(row.Key), RowIndex: row.Index, Indent: row.Indent, Part: "row"}
		rowCtx := context.WithValue(control.WithoutField(ctx), roleKey{}, role)
		declared := RowProps{}
		if props.OnRow != nil {
			var err error
			declared, err = props.OnRow(rowCtx, record, row.Index)
			if err != nil {
				return nil, err
			}
		}
		encoded, err := p.add(identity, role, rowCellProps(declared))
		if err != nil {
			return nil, err
		}
		out := protocol.TableBodyProps{Index: row.Index, Row: row.Key, Props: encoded, Cells: []protocol.TableCellProps{}}
		if rowClass != nil {
			out.RowClassName, err = rowClass(rowCtx, record, row.Index, row.Indent)
			if err != nil {
				return nil, err
			}
		}
		for index, leaf := range initial.Plan.LeafColumns {
			column, ok := columns[leaf.Key]
			callback := column.OnCell
			if leaf.Kind == "selection" {
				callback = selectionOnCell
			}
			if (!ok && leaf.Kind != "selection") || callback == nil {
				continue
			}
			cellRole := role
			cellRole.Part, cellRole.ColumnKey, cellRole.CellIndex = "cell-props", leaf.Key, index
			cellRole.PhysicalOwner += "-cell-" + shortKey([]byte(leaf.Key))
			declared, err := callback(context.WithValue(control.WithoutField(ctx), roleKey{}, cellRole), record, row.Index)
			if err != nil {
				return nil, err
			}
			cell, err := p.add(identity+"/"+leaf.Key, cellRole, declared)
			if err != nil {
				return nil, err
			}
			out.Cells = append(out.Cells, protocol.TableCellProps{Column: leaf.Key, Props: cell})
		}
		p.wire.Body = append(p.wire.Body, out)
	}
	if !props.ShowHeader.Or(true) {
		return p, nil
	}
	for rowIndex, row := range initial.SerializedLayout.HeaderRows {
		identity := fmt.Sprintf("header-%d", rowIndex)
		role := Role{Owner: id, PhysicalOwner: id + "-" + identity, RowIndex: rowIndex, Part: "header-row"}
		rowColumns := []Column[T]{}
		for _, cell := range row {
			column, ok := columns[cell.ColumnKey]
			if !ok {
				column.Key = cell.ColumnKey
				for _, leaf := range initial.Plan.LeafColumns {
					if leaf.Key != cell.ColumnKey {
						continue
					}
					column.Width, column.Align = leaf.Width, leaf.Align
					if leaf.Kind == "selection" {
						column.Title = content.View(checkboxes["header"])
					}
					if leaf.Kind == "expand" {
						if expansion, ok := props.Expandable.(expandableSource[T]); ok {
							column.Title = expansion.tableExpandTitle()
						}
					}
				}
			}
			rowColumns = append(rowColumns, cloneColumns([]Column[T]{column})[0])
		}
		declared := RowProps{}
		if props.OnHeaderRow != nil {
			var err error
			declared, err = props.OnHeaderRow(context.WithValue(control.WithoutField(ctx), roleKey{}, role), rowColumns, rowIndex)
			if err != nil {
				return nil, err
			}
		}
		encoded, err := p.add(identity, role, rowCellProps(declared))
		if err != nil {
			return nil, err
		}
		out := protocol.TableHeaderProps{Index: rowIndex, Props: encoded, Cells: []protocol.TableCellProps{}}
		for index, cell := range row {
			column, ok := columns[cell.ColumnKey]
			if !ok || column.OnHeaderCell == nil {
				continue
			}
			cellRole := role
			cellRole.ColumnKey, cellRole.CellIndex, cellRole.Part = cell.ColumnKey, index, "header-cell"
			cellRole.PhysicalOwner += "-cell-" + shortKey([]byte(cell.ColumnKey))
			declared, err := column.OnHeaderCell(context.WithValue(control.WithoutField(ctx), roleKey{}, cellRole), cloneColumns([]Column[T]{column})[0])
			if err != nil {
				return nil, err
			}
			encoded, err := p.add(identity+"/"+cell.ColumnKey, cellRole, declared)
			if err != nil {
				return nil, err
			}
			out.Cells = append(out.Cells, protocol.TableCellProps{Column: cell.ColumnKey, Props: encoded})
		}
		p.wire.Header = append(p.wire.Header, out)
	}
	return p, nil
}

func (p *preparedElementProps) bind(ctx context.Context, key string, wire *protocol.TableNativeProps) error {
	declared, ok := p.declared[key]
	if !ok {
		return nil
	}
	role := p.roles[key]
	ctx = context.WithValue(control.WithoutField(ctx), roleKey{}, role)
	if raw, ok := wire.Attrs["id"]; ok {
		var id string
		if err := json.Unmarshal(raw, &id); err != nil {
			return fmt.Errorf("table: native id must be a string")
		}
		if id != "" {
			scope, err := render.FromContext(ctx)
			if err != nil {
				return err
			}
			if err = scope.ClaimID(id); err != nil {
				return err
			}
		}
	}
	if declared.OnClick.IsSet() {
		for _, listener := range declared.Events {
			if listener.Type == "click" && !listener.Capture {
				return fmt.Errorf("table: duplicate native click binding")
			}
		}
	}
	var err error
	wire.OnClick, err = control.Event(ctx, declared.OnClick)
	if err != nil {
		return err
	}
	wire.Events, err = control.DOMEvents(ctx, declared.Events)
	return err
}
