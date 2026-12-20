package table

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"io"
)

type FixedType string

const (
	FixStart FixedType = "start"
	FixEnd   FixedType = "end"
	FixLeft  FixedType = "left"
	FixRight FixedType = "right"
)

type Layout string

const (
	LayoutAuto  Layout = "auto"
	LayoutFixed Layout = "fixed"
)

type ScrollConfig = config.TableScrollConfig

type Expand[T any] struct {
	Expanded bool        `json:"expanded"`
	Record   value.Value `json:"record"`
}

func (e Expand[T]) Row() (T, error) { var row T; err := e.Record.Decode(&row); return row, err }

type ExpandedRowsChange[K any] struct {
	ExpandedRowKeys []K `json:"expandedRowKeys"`
}
type ExpandIconInfo[T any] struct {
	// Type is "row" or "all".
	Type                 string
	Record               T
	Expanded, Expandable bool
	Index, Indent        int
}
type Expandable[T, K any] struct {
	ExpandedRowKeys, DefaultExpandedRowKeys option.Value[[]K]
	Bind                                    state.Binding[[]K]
	DefaultExpandAllRows                    bool
	ShowExpandAll                           bool
	OnExpandAll                             event.Binding[bool]
	ChildrenColumnName                      string
	RowExpandable                           expr.Expression
	ExpandedRowRender                       func(context.Context, T, int, int, bool) (content.Node, error)
	ExpandedRowClassName                    func(T, int, int) string
	ExpandIcon                              func(context.Context, ExpandIconInfo[T]) (content.Node, error)
	ExpandRowByClick                        bool
	// ForceRender 在展开前挂载可展开行的详情。虚拟列表只为已挂载的行准备详情。
	ForceRender      bool
	IndentSize       option.Value[float64]
	ShowExpandColumn option.Value[bool]
	ColumnTitle      content.Node
	// RenderColumnTitle may adopt the expand-all control once.
	RenderColumnTitle func(context.Context, content.Node) (content.Node, error)
	// ColumnWidth accepts number|string. Fixed accepts bool or a FixedType constant.
	ColumnWidth, Fixed   any
	OnExpand             event.Binding[Expand[T]]
	OnExpandedRowsChange event.Binding[ExpandedRowsChange[K]]
}
type expandableSource[T any] interface {
	tableExpansionClone() any
	tableExpandable(context.Context) (map[string]any, error)
	tableExpanded(context.Context, T, int, int, bool) (content.Node, error)
	tableExpandTitle() content.Node
	tableRenderExpandTitle(context.Context, content.Node) (content.Node, error)
	tableCustomExpansion() bool
	tableExpandedClass(T, int, int) string
	tableExpandIcon(context.Context, ExpandIconInfo[T]) (content.Node, error)
}

func (e Expandable[T, K]) tableExpansionClone() any {
	e.ExpandedRowKeys = cloneList(e.ExpandedRowKeys)
	e.DefaultExpandedRowKeys = cloneList(e.DefaultExpandedRowKeys)
	return e
}

func (e Expandable[T, K]) tableCustomExpansion() bool {
	return e.ExpandedRowClassName != nil || e.ExpandIcon != nil || e.RenderColumnTitle != nil
}
func (e Expandable[T, K]) tableExpandedClass(row T, index, indent int) string {
	if e.ExpandedRowClassName == nil {
		return ""
	}
	return e.ExpandedRowClassName(row, index, indent)
}
func (e Expandable[T, K]) tableExpandIcon(ctx context.Context, info ExpandIconInfo[T]) (content.Node, error) {
	if e.ExpandIcon == nil {
		return content.Node{}, nil
	}
	return e.ExpandIcon(ctx, info)
}
func (e Expandable[T, K]) tableExpandTitle() content.Node { return e.ColumnTitle }
func (e Expandable[T, K]) tableRenderExpandTitle(ctx context.Context, icon content.Node) (content.Node, error) {
	if e.RenderColumnTitle != nil {
		return e.RenderColumnTitle(ctx, icon)
	}
	return icon, nil
}
func prepareExpandTitle[T any](ctx context.Context, id string, components Components, expansion expandableSource[T], all *expandAllIcon) (templ.Component, error) {
	if title := expansion.tableExpandTitle(); !title.IsNullish() {
		return contents.Render(title, nil), nil
	}
	ctx = context.WithValue(control.WithoutField(ctx), roleKey{}, Role{Owner: id, Part: "expand-title"})
	var icon content.Node
	if all != nil {
		adopted := false
		icon = content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			if adopted {
				return fmt.Errorf("table: expand-all control must be rendered at most once")
			}
			adopted = true
			var body templ.Component
			if components.ExpandIcon != nil {
				node, err := components.ExpandIcon(ctx, ExpandIconInfo[any]{Type: "all", Expanded: all.AriaExpanded, Expandable: all.Expandable})
				if err != nil {
					return err
				}
				if node.IsSet() {
					body = contents.Render(node, nil)
				}
			}
			return expandAllTemplate(*all, body).Render(ctx, w)
		}))
	}
	title, err := expansion.tableRenderExpandTitle(ctx, icon)
	if err != nil {
		return nil, err
	}
	return contents.Render(title, nil), nil
}
func (e Expandable[T, K]) tableExpanded(ctx context.Context, row T, index, indent int, expanded bool) (content.Node, error) {
	if e.ExpandedRowRender == nil {
		return content.Node{}, fmt.Errorf("table: missing expanded row renderer")
	}
	return e.ExpandedRowRender(ctx, row, index, indent, expanded)
}
func (e Expandable[T, K]) tableExpandable(ctx context.Context) (map[string]any, error) {
	if e.RenderColumnTitle != nil && e.ColumnTitle.IsSet() {
		return nil, fmt.Errorf("table: ColumnTitle and RenderColumnTitle are mutually exclusive")
	}
	if e.Bind.IsSet() && (e.ExpandedRowKeys.IsSet() || e.DefaultExpandedRowKeys.IsSet()) || e.ExpandedRowKeys.IsSet() && e.DefaultExpandedRowKeys.IsSet() {
		return nil, fmt.Errorf("table: expanded keys Value/Default/Bind are mutually exclusive")
	}
	model, err := codec.For[[]K]()
	if err != nil {
		return nil, err
	}
	if model.Items == nil || (model.Items.Kind != "string" && model.Items.Kind != "number") {
		return nil, fmt.Errorf("table: expanded keys must use a string or number codec")
	}
	var keys any
	controlled := e.ExpandedRowKeys.IsSet()
	var binding *protocol.ValueBinding
	if e.Bind.IsSet() {
		raw, initial, err := e.Bind.Source(ctx)
		if err != nil {
			return nil, err
		}
		b, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		if err != nil {
			return nil, err
		}
		binding = &b
		keys = initial
		controlled = true
	} else if e.ExpandedRowKeys.IsNull() {
		keys = nil
	} else if v, ok := e.ExpandedRowKeys.Get(); ok {
		if v == nil {
			return nil, fmt.Errorf("table: Some(nil) expanded keys requires Null")
		}
		keys = v
	}
	out := map[string]any{"keys": keys, "codec": model, "controlled": controlled, "defaultExpandAllRows": e.DefaultExpandAllRows, "childrenColumnName": e.ChildrenColumnName, "expandedRowRender": e.ExpandedRowRender != nil, "expandRowByClick": e.ExpandRowByClick}
	if e.ShowExpandAll {
		out["showExpandAll"] = true
	}
	if e.ForceRender {
		out["forceRender"] = true
	}
	if binding != nil {
		out["binding"] = binding
	}
	if e.DefaultExpandedRowKeys.IsNull() {
		out["defaultKeys"] = nil
	} else if v, ok := e.DefaultExpandedRowKeys.Get(); ok {
		if v == nil {
			return nil, fmt.Errorf("table: Some(nil) default expanded keys requires Null")
		}
		out["defaultKeys"] = v
	}
	if e.IndentSize.IsNull() || e.ShowExpandColumn.IsNull() {
		return nil, fmt.Errorf("table: expansion bool/number options cannot be null")
	}
	if n, ok := e.IndentSize.Get(); ok {
		out["indentSize"] = n
	}
	if b, ok := e.ShowExpandColumn.Get(); ok {
		out["showExpandColumn"] = b
	}
	if e.ColumnWidth != nil {
		v, err := dimension(e.ColumnWidth, false)
		if err != nil {
			return nil, err
		}
		out["columnWidth"] = v
	}
	if e.Fixed != nil {
		v, err := fixed(e.Fixed)
		if err != nil {
			return nil, err
		}
		out["fixed"] = v
	}
	if p, err := expression(e.RowExpandable); err != nil {
		return nil, err
	} else if p != nil {
		out["rowExpandable"] = p
	}
	if b, err := control.Event(ctx, e.OnExpandAll); err != nil {
		return nil, err
	} else if b != nil {
		out["onExpandAll"] = b
	}
	if b, err := control.Event(ctx, e.OnExpand); err != nil {
		return nil, err
	} else if b != nil {
		out["onExpand"] = b
	}
	if b, err := control.Event(ctx, e.OnExpandedRowsChange); err != nil {
		return nil, err
	} else if b != nil {
		out["onExpandedRowsChange"] = b
	}
	return out, nil
}
