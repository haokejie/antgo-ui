package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

type virtualPropertyRequest struct {
	Kind   string          `json:"kind"`
	Row    json.RawMessage `json:"row"`
	Index  int             `json:"index"`
	Column string          `json:"column,omitempty"`
	Indent int             `json:"indent"`
}

type virtualProperties[T any] struct {
	indices            map[string]int
	selectionColumn    string
	prepared           *preparedElementProps
	props              Props[T]
	id                 string
	columns            map[string]Column[T]
	records            map[string]T
	rows               map[string]nativeFlatRow
	positions          map[string]int
	rowDone, classDone map[string]bool
	class              func(context.Context, T, int, int) (string, error)
}

func prepareVirtualProperties[T any](ctx context.Context, props Props[T], id string, initial initialView, columns map[string]Column[T], records map[string]T, checkboxes map[string]templ.Component) (*virtualProperties[T], error) {
	static, class, err := rowClassSource[T](props.RowClassName)
	if err != nil {
		return nil, err
	}
	headerProps := props
	headerProps.OnRow, headerProps.RowClassName = nil, static
	prepared, err := prepareElementProps(ctx, headerProps, id, initial, columns, records, checkboxes)
	if err != nil {
		return nil, err
	}
	prepared.wire.OnRow = props.OnRow != nil
	prepared.wire.RowClassCallback = class != nil
	prepared.wire.DynamicRows = prepared.wire.DynamicRows || props.OnRow != nil || class != nil
	indices := map[string]int{}
	selectionColumn := ""
	for index, leaf := range initial.Plan.LeafColumns {
		indices[leaf.Key] = index
		if leaf.Kind == "selection" {
			selectionColumn = leaf.Key
		}
	}
	rows := map[string]nativeFlatRow{}
	for _, row := range initial.Plan.FlatRows {
		rows[keyToken(row.Key)] = row
	}
	return &virtualProperties[T]{prepared: prepared, props: props, id: id, columns: columns, records: records, rows: rows, positions: map[string]int{}, rowDone: map[string]bool{}, classDone: map[string]bool{}, class: class, indices: indices, selectionColumn: selectionColumn}, nil
}

func (p *virtualProperties[T]) resolve(ctx context.Context, raw json.RawMessage) (any, error) {
	var request virtualPropertyRequest
	if err := json.Unmarshal(raw, &request); err != nil {
		return nil, err
	}
	if _, err := primitiveKey(json.RawMessage(request.Row)); err != nil {
		return nil, err
	}
	key := keyToken(request.Row)
	row, ok := p.rows[key]
	if !ok || row.Index != request.Index {
		return nil, fmt.Errorf("table: virtual property request is outside its current data frame")
	}
	record, ok := p.records[key]
	if !ok {
		return nil, fmt.Errorf("table: virtual property record is missing")
	}
	position, exists := p.positions[key]
	if !exists {
		position = len(p.prepared.wire.Body)
		p.positions[key] = position
		p.prepared.wire.Body = append(p.prepared.wire.Body, protocol.TableBodyProps{Row: row.Key, Index: row.Index, Props: emptyNativeProps(), Cells: []protocol.TableCellProps{}})
	}
	body := &p.prepared.wire.Body[position]
	identity := "row-" + rowHash(row.Key)
	role := Role{Owner: p.id, PhysicalOwner: p.id + "-" + identity, RowKey: string(row.Key), RowIndex: row.Index, Indent: row.Indent, Part: "row"}
	callbackCtx := context.WithValue(control.WithoutField(ctx), roleKey{}, role)
	switch request.Kind {
	case "row":
		if p.props.OnRow == nil {
			return nil, fmt.Errorf("table: undeclared virtual OnRow")
		}
		if !p.rowDone[key] {
			declared, err := p.props.OnRow(callbackCtx, record, row.Index)
			if err != nil {
				return nil, err
			}
			body.Props, err = p.prepared.add(identity, role, rowCellProps(declared))
			if err != nil {
				return nil, err
			}
			p.rowDone[key] = true
		}
		return body.Props, nil
	case "class":
		if p.class == nil {
			return nil, fmt.Errorf("table: undeclared virtual RowClassName")
		}
		if !p.classDone[key] {
			var err error
			body.RowClassName, err = p.class(callbackCtx, record, row.Index, row.Indent)
			if err != nil {
				return nil, err
			}
			p.classDone[key] = true
		}
		return body.RowClassName, nil
	case "cell":
		column, ok := p.columns[request.Column]
		callback := column.OnCell
		if !ok && request.Column == p.selectionColumn {
			if declared, err := selectionCellProps(p.props); err != nil {
				return nil, err
			} else if declared != nil {
				if _, current := p.indices[request.Column]; current {
					callback = declared
				}
			}
		}
		if callback == nil {
			return nil, fmt.Errorf("table: undeclared virtual OnCell")
		}
		for _, cell := range body.Cells {
			if cell.Column == request.Column {
				return cell.Props, nil
			}
		}
		role.Part, role.ColumnKey = "cell-props", request.Column
		role.PhysicalOwner += "-cell-" + shortKey([]byte(request.Column))
		index, exists := p.indices[request.Column]
		if !exists {
			return nil, fmt.Errorf("table: virtual property column is not a current leaf")
		}
		role.CellIndex = index
		declared, err := callback(context.WithValue(control.WithoutField(ctx), roleKey{}, role), record, row.Index)
		if err != nil {
			return nil, err
		}
		encoded, err := p.prepared.add(identity+"/"+request.Column, role, declared)
		if err != nil {
			return nil, err
		}
		body.Cells = append(body.Cells, protocol.TableCellProps{Column: request.Column, Props: encoded})
		return encoded, nil
	default:
		return nil, fmt.Errorf("table: unknown virtual property request")
	}
}

func (p *virtualProperties[T]) bind(ctx context.Context, virtual nativeVirtual) error {
	for _, row := range append(append([]nativeVirtualRow{}, virtual.Rows...), virtual.ExtraRows...) {
		position, ok := p.positions[keyToken(row.Key)]
		if !ok {
			if p.prepared.wire.DynamicRows {
				return fmt.Errorf("table: missing consumed virtual row properties")
			}
			continue
		}
		body := &p.prepared.wire.Body[position]
		identity := "row-" + rowHash(row.Key)
		if err := p.prepared.bind(ctx, identity, &body.Props); err != nil {
			return err
		}
		for _, cell := range row.Cells {
			if !cell.DomPresent {
				continue
			}
			for i := range body.Cells {
				if body.Cells[i].Column == cell.ColumnKey {
					if err := p.prepared.bind(ctx, identity+"/"+cell.ColumnKey, &body.Cells[i].Props); err != nil {
						return err
					}
				}
			}
		}
	}
	return nil
}
