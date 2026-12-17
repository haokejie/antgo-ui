// Package pagination 提供受控或非受控分页、快速跳转与真实 Select 尺寸选择器。
package pagination

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

type Align string

const (
	Start  Align = "start"
	Center Align = "center"
	End    Align = "end"
)

type ItemType string

const (
	Page     ItemType = "page"
	Prev     ItemType = "prev"
	Next     ItemType = "next"
	JumpPrev ItemType = "jump-prev"
	JumpNext ItemType = "jump-next"
)

type Change struct {
	Current  float64 `json:"current"`
	PageSize float64 `json:"pageSize"`
	// RecommendPage preserves the first visible item when the page size changes.
	RecommendPage *float64 `json:"recommendPage,omitempty"`
}
type SimpleConfig struct{ ReadOnly option.Value[bool] }
type QuickJumperConfig struct{ GoButton content.Node }
type SizeChangerConfig struct{ SelectProps selectbox.Props[float64] }
type ItemRenderInfo struct {
	Page     float64
	Type     ItemType
	Original content.Node
	// Attributes carries the native control semantics. A custom Go root
	// forwards it explicitly; an adopted Original already includes it.
	Attributes templ.Attributes
}

func (i ItemRenderInfo) Render(renderer element.Renderer, children ...templ.Component) content.Node {
	return content.View(renderer(i.Attributes, render.Group(children...)))
}

type TotalInfo struct {
	Total float64
	Range [2]float64
}
type Props struct {
	ID, Class, RootClass, PrefixCls, SelectPrefixCls      string
	Ref                                                   Ref
	Key                                                   key.Value
	Attrs                                                 templ.Attributes
	Events                                                event.DOMEvents
	Current, DefaultCurrent, PageSize, DefaultPageSize    option.Value[float64]
	Bind, PageSizeBind                                    state.Binding[float64]
	Total                                                 float64
	Size                                                  config.Size
	Align                                                 Align
	Disabled, Responsive, ShowLessItems, HideOnSinglePage bool
	ShowTitle, ShowPrevNextJumpers                        option.Value[bool]
	TotalBoundaryShowSizeChanger                          option.Value[float64]
	Simple, ShowQuickJumper, ShowSizeChanger              any
	PageSizeOptions                                       []any
	Locale                                                map[string]string
	PrevIcon, NextIcon, JumpPrevIcon, JumpNextIcon        content.Node
	ItemRender                                            func(ItemRenderInfo) content.Node
	Components                                            Components
	ShowTotal                                             func(TotalInfo) content.Node
	OnChange, OnShowSizeChange                            event.Binding[Change]
	ClassNames                                            semantic.ClassNames
	Styles                                                semantic.Styles
	Style                                                 semantic.Style
	ResolveSemantic                                       semantic.Resolver
	renderer                                              *rendererState
}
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
	if a.ref.id == "" {
		return nil, fmt.Errorf("pagination: zero Ref")
	}
	return event.NewCommand[any](a.kind, a.ref.id, nil).JSON(ctx)
}
