// Package popconfirm 提供复用 Popover 浮层的确认操作。
package popconfirm

import (
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

type Placement = tooltip.Placement
type Overflow = tooltip.Overflow
type Align = tooltip.Align
type Ref = tooltip.Ref
type Confirm = event.DOMEvent
type Cancel = event.DOMEvent

const (
	Top         = tooltip.Top
	Bottom      = tooltip.Bottom
	Left        = tooltip.Left
	Right       = tooltip.Right
	TopLeft     = tooltip.TopLeft
	TopRight    = tooltip.TopRight
	BottomLeft  = tooltip.BottomLeft
	BottomRight = tooltip.BottomRight
	LeftTop     = tooltip.LeftTop
	LeftBottom  = tooltip.LeftBottom
	RightTop    = tooltip.RightTop
	RightBottom = tooltip.RightBottom
)

func NewRef(id string) Ref { return tooltip.NewRef(id) }

type Props struct {
	ID, PrefixCls, RootClass, Class, OpenClass string
	TriggerID, ContentID                       string
	Key                                        key.Value
	Ref                                        Ref
	Title, Description, Icon                   content.Node
	// RenderTitle/RenderDescription 在一次 SSR 或 Region 渲染中各执行一次。
	RenderTitle, RenderDescription   func() content.Node
	OkText, CancelText               content.Node
	OkType                           button.Type
	OkButtonProps, CancelButtonProps *button.Props
	// 非 nil 优先于 OkButtonProps.Loading，并可显式声明 Active=false。
	// 否则非零 OkButtonProps.Loading 覆盖异步确认的内建 loading。
	OkButtonLoading                                           *button.LoadingConfig
	ShowCancel                                                option.Value[bool]
	RenderTrigger                                             element.Renderer
	TriggerAttrs                                              templ.Attributes
	TriggerClass                                              string
	TriggerStyle                                              semantic.Style
	Events                                                    event.DOMEvents
	Open, DefaultOpen, Disabled                               option.Value[bool]
	Bind                                                      state.Binding[bool]
	Trigger                                                   []string
	Placement                                                 Placement
	Arrow, PointAtCenter, AutoAdjustOverflow                  option.Value[bool]
	Overflow                                                  *Overflow
	Align                                                     Align
	BuiltinPlacements                                         map[Placement]Align
	MouseEnterDelay, MouseLeaveDelay                          option.Value[float64]
	DestroyOnHidden, DestroyTooltipOnHide, Fresh, ForceRender option.Value[bool]
	PopupContainer, TooltipContainer                          string
	ZIndex                                                    option.Value[float64]
	MotionName                                                string
	Color                                                     option.Value[string]
	ClassNames                                                semantic.ClassNames
	Styles                                                    semantic.Styles
	Style                                                     semantic.Style
	ResolveSemantic                                           semantic.Resolver
	OverlayClass                                              string
	OverlayStyle, OverlayInnerStyle                           semantic.Style
	OnOpenChange, AfterOpenChange                             event.Binding[bool]
	// 本地动作同步关闭；HTTP endpoint 成功完成响应事务后关闭，失败保留浮层。
	OnConfirm event.Binding[Confirm]
	OnCancel  event.Binding[Cancel]
	// 事件来自真实 Popover popup；内层 Overlay 不再重复派发。
	OnPopupClick event.Binding[event.DOMEvent]
}
