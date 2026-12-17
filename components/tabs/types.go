// Package tabs switches between keyed content panels with accessible navigation.
package tabs

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"time"
)

type Kind string

const (
	Line         Kind = "line"
	Card         Kind = "card"
	EditableCard Kind = "editable-card"
)

type Placement string

const (
	Top    Placement = "top"
	Bottom Placement = "bottom"
	Start  Placement = "start"
	End    Placement = "end"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

type Item struct {
	Key                          string
	Label, Icon, Body, CloseIcon content.Node
	BodySource                   *content.AsyncSource
	// MenuLabel supplies a separate logical owner for managed Go label content.
	// Unset uses Label; explicit null is retained. This does not change the tab label.
	MenuLabel                 content.Node
	Disabled, ForceRender     bool
	Closable, DestroyOnHidden option.Value[bool]
	DestroyInactiveTabPane    option.Value[bool]
	Class                     string
	Style                     semantic.Style
}
type Animated struct{ InkBar, TabPane option.Value[bool] }

// IndicatorScale is an explicit synchronous local length rule. A Go function is
// not serialized or silently evaluated once in place of a browser callback.
type IndicatorScale struct {
	Factor, Offset float64
	Min, Max       option.Value[float64]
}
type Indicator struct {
	Size  any
	Align string
}
type Extra struct{ Left, Right content.Node }
type Change struct {
	Key string `json:"key"`
}
type TabClick struct {
	Key   string         `json:"key"`
	Event event.DOMEvent `json:"event"`
}
type Edit struct {
	Action string               `json:"action"`
	Key    option.Value[string] `json:"key"`
	Event  event.DOMEvent       `json:"event"`
}
type Scroll struct {
	Direction string `json:"direction"`
}
type OpenChange struct {
	Open bool `json:"open"`
}
type VisibleChange struct {
	Visible bool `json:"visible"`
}

type More struct {
	Icon, Overlay content.Node
	PopupRender   func(content.Node) content.Node
	// PopupRenderWithInfo can replace the default menu or use its live hidden items and close action.
	PopupRenderWithInfo             func(PopupRenderInfo) content.Node
	Trigger, ShowAction, HideAction []string
	Open                            option.Value[bool]
	BindOpen                        state.Binding[bool]
	OnOpenChange                    event.Binding[OpenChange]
	// Deprecated: use Open.
	Visible option.Value[bool]
	// Deprecated: use BindOpen.
	BindVisible state.Binding[bool]
	// Deprecated: use OnOpenChange.
	OnVisibleChange                                                                   event.Binding[VisibleChange]
	OnOverlayClick                                                                    event.Binding[event.DOMEvent]
	PrefixCls, Class, OpenClass, PopupContainer, Placement, TransitionName, Animation string
	Style                                                                             semantic.Style
	MouseEnterDelay, MouseLeaveDelay                                                  option.Value[time.Duration]
	AutoDestroy, AutoFocus, Arrow, MinWidthMatchTrigger                               option.Value[bool]
}
type TabBarInfo struct {
	Props Props
	// Default is the actual managed tab bar, not a second stateful implementation.
	Default templ.Component
}
type Props struct {
	ID, Class, RootClass, PrefixCls         string
	Ref                                     Ref
	Key                                     key.Value
	Attrs                                   templ.Attributes
	Events                                  event.DOMEvents
	Items                                   []Item
	ActiveKey, DefaultActiveKey             option.Value[string]
	BindActiveKey                           state.Binding[string]
	Type                                    Kind
	Size                                    config.Size
	Placement                               Placement
	TabPosition                             option.Value[string]
	Centered, HideAdd                       bool
	AddIcon, RemoveIcon, MoreIcon           content.Node
	Animated                                any
	Indicator                               *Indicator
	IndicatorSize                           any
	Extra                                   Extra
	ExtraContent                            content.Node
	More                                    *More
	PopupClass                              option.Value[string]
	TabBarGutter                            option.Value[float64]
	TabBarStyle                             semantic.Style
	DestroyOnHidden, DestroyInactiveTabPane option.Value[bool]
	OnChange                                event.Binding[Change]
	OnEdit                                  event.Binding[Edit]
	OnTabClick                              event.Binding[TabClick]
	OnTabScroll                             event.Binding[Scroll]
	ClassNames                              semantic.ClassNames
	Styles                                  semantic.Styles
	Style                                   semantic.Style
	ResolveSemantic                         semantic.Resolver
	// RenderTabBar is a Go SSR/Region wrapper around the real managed Default bar.
	// Continuous Go render functions are never pretended to run inside the browser.
	RenderTabBar func(TabBarInfo) templ.Component
}
