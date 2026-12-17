// Package transfer 提供双栏数据移动、选择、搜索和分页。
package transfer

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
)

// Direction 始终表示逻辑方向。即使使用 RTL，Left 对应 Source，Right 对应 Target。
type Direction string

const (
	Left  Direction = "left"
	Right Direction = "right"
)

type Side string

const (
	Source Side = "source"
	Target Side = "target"
)

type Ref struct{ id string }

func NewRef(id string) Ref        { return Ref{id} }
func (r Ref) ID() string          { return r.id }
func (r Ref) Focus() event.Action { return refAction{r, "component.focus"} }
func (r Ref) Blur() event.Action  { return refAction{r, "component.blur"} }

type refAction struct {
	ref  Ref
	kind string
}

func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.ref.ID() == "" {
		return nil, fmt.Errorf("transfer: zero Ref")
	}
	return event.NewCommand[any](a.kind, a.ref.ID(), nil).JSON(ctx)
}

// Item.Data 是完整业务对象；Key、非空 Title/Description 与 Disabled 为便捷声明。
// 显式空字段可放在 Data 中。Label 是有限静态 render 来源，不以 DOM.textContent 参与搜索。
type Item struct {
	Data               any
	Key                any
	Title, Description string
	Disabled           bool
	Label              content.Node
}
type RenderResult struct {
	Label content.Node
	Value option.Value[string]
}
type SearchConfig struct{ Placeholder, DefaultValue string }
type PaginationConfig struct {
	PageSize                               option.Value[float64]
	Simple, ShowSizeChanger, ShowLessItems option.Value[bool]
}
type Locale struct {
	Titles, NotFoundContent                                                                                                       []content.Node
	SearchPlaceholder, ItemUnit, ItemsUnit, Remove, SelectAll, DeselectAll, SelectCurrent, SelectInvert, RemoveAll, RemoveCurrent option.Value[string]
}
type Change[K any] struct {
	TargetKeys []K       `json:"targetKeys"`
	Direction  Direction `json:"direction"`
	MoveKeys   []K       `json:"moveKeys"`
}
type SelectChange[K any] struct {
	SourceSelectedKeys []K `json:"sourceSelectedKeys"`
	TargetSelectedKeys []K `json:"targetSelectedKeys"`
}
type SearchChange struct {
	Direction Direction `json:"direction"`
	Value     string    `json:"value"`
}
type Scroll struct {
	Direction Direction      `json:"direction"`
	Event     event.DOMEvent `json:"event"`
}
type ListInfo[K any] struct {
	Ref                       Ref
	Side                      Side
	Direction                 Direction
	Disabled                  bool
	DataSource, FilteredItems []Item
	SelectedKeys              []K
	FilterValue               string
	Current, PageSize         float64
}

func (i ListInfo[K]) Select(k K, checked bool) event.Action { return i.Ref.Select(i.Side, k, checked) }
func (i ListInfo[K]) SelectAll(keys []K, checkAll any) event.Action {
	return i.Ref.SelectAll(i.Side, keys, checkAll)
}

type ActionInfo struct {
	Direction Direction
	Disabled  bool
	Icon      templ.Component
	Content   content.Node
	owner     string
}

// Render 采用真实 Button；它自己的 OnClick 先执行，移动操作由 Transfer parent 能力接续。
func (i ActionInfo) Render(p button.Props, children ...templ.Component) content.Node {
	attrs := templ.Attributes{"data-antgo-transfer-action": string(i.Direction), "data-antgo-transfer-owner": i.owner, "data-antgo-transfer-action-disabled": fmt.Sprint(p.Disabled.Or(false))}
	p.Disabled = option.Some(p.Disabled.Or(false) || i.Disabled)
	child := button.New(p, children...)
	return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return child.Render(buttonfamily.With(ctx, buttonfamily.Frame{Component: "button", TransientDisabled: true, Attributes: attrs}), w)
	}))
}

type Props[K any] struct {
	ID, Class, RootClass, PrefixCls                      string
	Ref                                                  Ref
	Key                                                  key.Value
	Attrs                                                templ.Attributes
	Events                                               event.DOMEvents
	DataSource                                           []Item
	TargetKeys, SelectedKeys                             option.Value[[]K]
	BindTargetKeys, BindSelectedKeys                     state.Binding[[]K]
	Disabled                                             option.Value[bool]
	Status                                               string
	HasStatus                                            bool // An explicit empty Status suppresses the Form.Item status.
	ShowSearch                                           any
	FilterOption                                         expr.Expression
	OneWay                                               bool
	ShowSelectAll                                        option.Value[bool]
	Pagination                                           any
	Titles, Actions, Operations, SelectAllLabels, Footer []content.Node
	SelectionsIcon                                       content.Node
	Locale                                               *Locale
	Render                                               func(Item) RenderResult
	RowKey                                               func(Item) any
	RenderAction                                         func(ActionInfo) content.Node
	// ListRender 描述有限 Go 列表内容。依赖实时参数的 Go 回调需要显式 Renderer。
	ListRender            func(ListInfo[K]) content.Node
	ListStyle             any
	OperationStyle, Style semantic.Style
	ClassNames            semantic.ClassNames
	Styles                semantic.Styles
	ResolveSemantic       semantic.Resolver
	OnChange              event.Binding[Change[K]]
	OnSelectChange        event.Binding[SelectChange[K]]
	OnSearch              event.Binding[SearchChange]
	OnScroll              event.Binding[Scroll]
	single                Side
	renderer              *transferRenderer[K]
}

type Role struct {
	Owner string
	Side  Side
	Index int
	Part  string
}
type roleKey struct{}

func ContentRole(ctx context.Context) (Role, bool) {
	r, ok := ctx.Value(roleKey{}).(Role)
	return r, ok
}
