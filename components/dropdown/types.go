// Package dropdown 提供带菜单或自定义内容的触发浮层及旧版复合按钮。
package dropdown

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

type Placement string

const (
	Top         Placement = "top"
	TopLeft     Placement = "topLeft"
	TopRight    Placement = "topRight"
	Bottom      Placement = "bottom"
	BottomLeft  Placement = "bottomLeft"
	BottomRight Placement = "bottomRight"
	Left        Placement = "left"
	LeftTop     Placement = "leftTop"
	LeftBottom  Placement = "leftBottom"
	Right       Placement = "right"
	RightTop    Placement = "rightTop"
	RightBottom Placement = "rightBottom"
	// TopCenter和BottomCenter保留固定上游的旧别名。
	TopCenter    Placement = "topCenter"
	BottomCenter Placement = "bottomCenter"
)

type Trigger string

const (
	Click       Trigger = "click"
	Hover       Trigger = "hover"
	ContextMenu Trigger = "contextMenu"
)

type OpenInfo struct {
	Source string `json:"source"`
}
type OpenChange struct {
	Open bool     `json:"open"`
	Info OpenInfo `json:"info"`
}

// PopupRenderer在SSR或Region渲染中生成一个有限来源。丢弃origin不会执行其Go内容。
type PopupRenderer func(origin content.Node) content.Node

type Props struct {
	button                          bool
	preparedMenu                    templ.Component
	ID, Class, RootClass, PrefixCls string
	TriggerID                       string
	Ref                             Ref
	Key                             key.Value
	Menu                            *menu.Props
	MenuActiveKey                   option.Value[string]
	Child                           content.Node
	// RenderTrigger必须将收到的attrs完整转发给一个真实HTML根元素。
	RenderTrigger                       element.Renderer
	TriggerAttrs                        templ.Attributes
	TriggerClass                        string
	ChildDisabled                       option.Value[bool]
	Events                              event.DOMEvents
	Open                                option.Value[bool]
	Bind                                state.Binding[bool]
	Disabled                            option.Value[bool]
	AutoFocus                           bool
	Arrow                               option.Value[bool]
	PointAtCenter                       bool
	Trigger                             []Trigger
	Placement                           Placement
	Align                               tooltip.Align
	AutoAdjustOverflow                  option.Value[bool]
	Overflow                            *tooltip.Overflow
	PopupContainer                      string
	TransitionName, OpenClass           option.Value[string]
	MouseEnterDelay, MouseLeaveDelay    option.Value[float64]
	ForceRender                         bool
	DestroyOnHidden, DestroyPopupOnHide option.Value[bool]
	PopupRender, DropdownRender         PopupRenderer
	OverlayClass                        option.Value[string]
	OverlayStyle                        semantic.Style
	ClassNames                          semantic.ClassNames
	Styles                              semantic.Styles
	ResolveSemantic                     semantic.Resolver
	OnOpenChange                        event.Binding[OpenChange]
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
		return nil, fmt.Errorf("dropdown: zero Ref")
	}
	return event.NewCommand[any](a.kind, a.ref.id, nil).JSON(ctx)
}

type ButtonProps struct {
	Props
	Type     button.Type
	HTMLType button.HTMLType
	Size     config.Size
	Danger   bool
	Loading  button.LoadingConfig
	OnClick  event.Binding[button.Click]
	Icon     content.Node
	Href     string
	Title    option.Value[string]
	// ButtonsRender只处理两个惰性声明；每个被采用的按钮真实渲染一次。
	ButtonsRender func([]templ.Component) []templ.Component
	Attrs         templ.Attributes
	Style         semantic.Style
}
