// Package list 提供固定 Ant Design 6.7.4 中保留的 List、Item 与 Meta。
package list

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
)

type Size string

const (
	Small   Size = "small"
	Default Size = "default"
	Large   Size = "large"
)

type Layout string

const (
	Horizontal Layout = "horizontal"
	Vertical   Layout = "vertical"
)

type Position string

const (
	Top    Position = "top"
	Bottom Position = "bottom"
	Both   Position = "both"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

type GridConfig struct {
	Gutter                        any
	Column                        float64
	XS, SM, MD, LG, XL, XXL, XXXL option.Value[float64]
}
type PaginationConfig struct {
	Props    pagination.Props
	Position Position
	// Total 未声明时使用 DataSource 长度；Some(0) 保留显式零。
	Total option.Value[float64]
}
type Locale struct{ EmptyText content.Node }
type Props[T any] struct {
	// RenderMode selects where initial content is rendered. Omit it to inherit.
	RenderMode                      rendering.Mode
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	DataSource                      []T
	// RenderItem 只渲染当前页，索引从当前页的第一条记录开始。
	RenderItem func(T, int) templ.Component
	// RowKey 接受字段名或 func(T) key.Value；未声明时读取 item.key，再用切片内索引。
	RowKey     any
	Grid       *GridConfig
	Pagination *PaginationConfig
	// Loading 接受 bool、spin.Props 或 *spin.Props；未声明等同 false。
	Loading                         any
	ItemLayout                      Layout
	Size                            Size
	Split                           option.Value[bool]
	Bordered                        bool
	Header, Footer, LoadMore, Extra content.Node
	Locale                          *Locale
	Style                           semantic.Style
	renderer                        *rendererState
}
type ItemProps struct {
	ID, Class, PrefixCls string
	Ref                  Ref
	Key                  key.Value
	Attrs                templ.Attributes
	Events               event.DOMEvents
	Actions              []content.Node
	Extra                content.Node
	Style, ColStyle      semantic.Style
	ClassNames           semantic.ClassNames
	Styles               semantic.Styles
}
type MetaProps struct {
	ID, Class, PrefixCls       string
	Ref                        Ref
	Key                        key.Value
	Attrs                      templ.Attributes
	Events                     event.DOMEvents
	Avatar, Title, Description content.Node
	Style                      semantic.Style
}
type Role struct {
	Owner string
	Key   key.Value
	Index int
	Part  string
}
type roleKey struct{}

func ContentRole(ctx context.Context) (Role, bool) {
	r, ok := ctx.Value(roleKey{}).(Role)
	return r, ok
}

// Grid 的断点类型与现有 Grid 完全相同。
type Breakpoint = grid.Breakpoint
