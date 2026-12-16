// Package masonry 提供原生测量驱动的瀑布流和单份 Go 内容。
package masonry

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

type Item[T any] struct {
	Key key.Value
	// Height 只保留在回调记录中；布局使用真实节点高度。
	Column, Height option.Value[float64]
	Children       content.Node
	Data           T
}
type ItemInfo[T any] struct {
	Item[T]
	Index int
	// Column 是实际布局列；它与 Item.Column 的指定列分别保留。
	Column float64
}
type Props[T any] struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Items                           []Item[T]
	// ItemRender 依赖实测列号，需通过 NewRenderer 提供 HTTP 来源。
	ItemRender      func(ItemInfo[T]) content.Node
	Columns, Gutter any
	Fresh           bool
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Style           semantic.Style
	ResolveSemantic semantic.Resolver
	// 每个值保留原生 {...item,column}，包括 data 与可选字段的 presence。
	OnLayoutChange event.Binding[[]value.Value]
	renderer       *rendererState
}
type Role struct {
	Owner string
	Key   key.Value
	Index int
	Part  string
}
type roleKey struct{}

// ContentRole 标明当前一次 Go 渲染的逻辑条目和 children/render 角色。
func ContentRole(ctx context.Context) (Role, bool) {
	r, ok := ctx.Value(roleKey{}).(Role)
	return r, ok
}
