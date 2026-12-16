package table

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"io"
)

type selectionContentSource[T any] interface {
	tableSelectionCell() func(context.Context, bool, T, int, content.Node) (content.Node, error)
	tableSelectionCellProps() func(context.Context, T, int) (CellProps, error)
}

func (s RowSelection[T, K]) tableSelectionClone() any {
	s.Selection = s.Selection.tableSelectionClone().(Selection[K])
	return s
}
func (s RowSelection[T, K]) tableSelection(ctx context.Context) (map[string]any, error) {
	out, err := s.Selection.tableSelection(ctx)
	if err != nil {
		return nil, err
	}
	if s.RenderCell != nil {
		out["renderCell"] = true
	}
	if s.OnCell != nil {
		out["onCell"] = true
	}
	return out, nil
}
func (s RowSelection[T, K]) tableSelectionCell() func(context.Context, bool, T, int, content.Node) (content.Node, error) {
	return s.RenderCell
}
func (s RowSelection[T, K]) tableSelectionCellProps() func(context.Context, T, int) (CellProps, error) {
	return s.OnCell
}

func (s RowSelection[T, K]) tableSelectionHasRecordCallbacks() bool {
	return s.RenderCell != nil || s.OnCell != nil
}

func selectionContents[T any](declaration any) (selectionContentSource[T], error) {
	if declaration == nil {
		return nil, nil
	}
	typed, ok := declaration.(selectionContentSource[T])
	if ok {
		return typed, nil
	}
	if source, ok := declaration.(interface{ tableSelectionHasRecordCallbacks() bool }); ok && source.tableSelectionHasRecordCallbacks() {
		return nil, fmt.Errorf("table: RowSelection record callbacks are incompatible with the Table data type")
	}
	return nil, nil
}
func selectionCellProps[T any](props Props[T]) (func(context.Context, T, int) (CellProps, error), error) {
	typed, err := selectionContents[T](props.RowSelection)
	if err != nil {
		return nil, err
	}
	if typed == nil {
		return nil, nil
	}
	return typed.tableSelectionCellProps(), nil
}

func selectionOrigin(id string, control *nativeChoiceControl) (content.Node, error) {
	if control == nil {
		return content.Node{}, nil
	}
	if control.Type != "checkbox" && control.Type != "radio" {
		return content.Node{}, fmt.Errorf("table: invalid selection Origin control")
	}
	checked, ok := control.Attrs["checked"].(bool)
	if !ok {
		return content.Node{}, fmt.Errorf("table: selection Origin is missing its checked state")
	}
	state := func(name string) (bool, error) {
		raw, exists := control.Attrs[name]
		if !exists {
			return false, nil
		} // The primitive's absent boolean prop is false.
		value, ok := raw.(bool)
		if !ok {
			return false, fmt.Errorf("table: selection Origin %s must be boolean", name)
		}
		return value, nil
	}
	disabled, err := state("disabled")
	if err != nil {
		return content.Node{}, err
	}
	indeterminate, err := state("indeterminate")
	if err != nil {
		return content.Node{}, err
	}
	actual := choiceNode(id, nativeChoice{Checked: checked, Disabled: disabled, Indeterminate: indeterminate, Control: control}, control.Type)
	used := false
	return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if used {
			return fmt.Errorf("table: selection Origin can be rendered once")
		}
		used = true
		return actual.Render(ctx, w)
	})), nil
}

func prepareSelectionCell[T any](ctx context.Context, id string, row nativeFlatRow, record T, column string, columnIndex int, call *nativeSelectionRender, required, extra, mustInvoke bool, callback func(context.Context, bool, T, int, content.Node) (content.Node, error), capture captureContent) (templ.Component, map[string]any, error) {
	if call == nil {
		if required || mustInvoke {
			return nil, nil, fmt.Errorf("table: missing original selection render invocation")
		}
		return nil, nil, nil
	}
	if call.Index < 0 {
		return nil, nil, fmt.Errorf("table: invalid selection render index")
	}
	role := Role{Owner: id, RowKey: string(row.Key), ColumnKey: column, RowIndex: call.Index, CellIndex: columnIndex, Indent: row.Indent, Part: "selection"}
	physical, source := "cell", "selection-cell"
	if extra {
		role.Part = "selection-extra"
		physical = "extra-cell"
		source = "selection-cell-extra"
	}
	role.PhysicalOwner = id + "-row-" + rowHash(row.Key) + "-" + physical + "-" + shortKey([]byte(column))
	origin, err := selectionOrigin(id+"-selection-"+rowHash(row.Key), &call.Origin)
	if err != nil {
		return nil, nil, err
	}
	node, err := callback(context.WithValue(control.WithoutField(ctx), roleKey{}, role), call.Checked, record, call.Index, origin)
	if err != nil {
		return nil, nil, err
	}
	if err = node.Validate(); err != nil {
		return nil, nil, err
	}
	if !required {
		return nil, nil, nil
	}
	name := source + "-" + rowHash(row.Key) + "-" + shortKey([]byte(column))
	body, err := capture(name, role, contents.Render(node, nil))
	if err != nil {
		return nil, nil, err
	}
	return body, map[string]any{"row": json.RawMessage(row.Key), "column": column, "source": name}, nil
}

func selectionHeaderRole(id string, plan nativePlan) (Role, error) {
	for index, column := range plan.LeafColumns {
		if column.Kind != "selection" {
			continue
		}
		for rowIndex, row := range plan.HeaderRows {
			for _, cell := range row {
				if cell.ColumnKey == column.Key {
					return Role{Owner: id, Part: "selection-header", ColumnKey: column.Key, RowIndex: rowIndex, CellIndex: index, PhysicalOwner: fmt.Sprintf("%s-header-%d-cell-%s", id, rowIndex, shortKey([]byte(column.Key)))}, nil
				}
			}
		}
	}
	return Role{}, fmt.Errorf("table: missing original selection header identity")
}
func prepareSelectionTitle[T any](ctx context.Context, p Props[T], id string, wire map[string]any, initial *initialView) (content.Node, bool, error) {
	if p.RowSelection == nil {
		return content.Node{}, false, nil
	}
	declaration, ok := p.RowSelection.(selectionSource)
	if !ok {
		return content.Node{}, false, fmt.Errorf("table: invalid selection content declaration")
	}
	callback := declaration.tableRenderColumnTitle()
	if callback == nil {
		node := declaration.tableColumnTitle()
		return node, node.Truthy(), nil
	}
	if initial.Plan.Selection == nil {
		return content.Node{}, false, fmt.Errorf("table: missing selection title origin plan")
	}
	selection, ok := wire["selection"].(map[string]any)
	if !ok {
		return content.Node{}, false, fmt.Errorf("table: missing selection title declaration")
	}
	originControl := initial.Plan.Selection.Header.OriginControl
	if selection["type"] == RadioSelection {
		if originControl != nil {
			return content.Node{}, false, fmt.Errorf("table: radio title Origin must be undefined")
		}
	} else if originControl == nil {
		return content.Node{}, false, fmt.Errorf("table: missing original header Checkbox")
	}
	origin, err := selectionOrigin(id+"-select-all", originControl)
	if err != nil {
		return content.Node{}, false, err
	}
	role, err := selectionHeaderRole(id, initial.Plan)
	if err != nil {
		return content.Node{}, false, err
	}
	node, err := callback(context.WithValue(control.WithoutField(ctx), roleKey{}, role), origin)
	if err != nil {
		return content.Node{}, false, err
	}
	if err = node.Validate(); err != nil {
		return content.Node{}, false, err
	}
	if node.IsSet() {
		selection["columnTitleValue"] = nativeTitleValue(node)
	} else {
		delete(selection, "columnTitleValue")
	}
	wire["renderState"] = initial.State
	if err = run(ctx, "prepare", map[string]any{"config": wire, "prefix": wire["prefix"]}, initial); err != nil {
		return content.Node{}, false, err
	}
	return node, true, nil
}
