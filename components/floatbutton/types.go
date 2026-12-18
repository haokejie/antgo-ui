// Package floatbutton provides floating actions, menu groups and scroll-to-top controls.
package floatbutton

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type Type = button.Type
type Shape = button.Shape
type HTMLType = button.HTMLType
type Click = button.Click

const (
	Default Type  = button.Default
	Primary Type  = button.Primary
	Circle  Shape = button.Circle
	Square  Shape = button.Square
)

type Trigger string

const (
	ClickTrigger Trigger = "click"
	HoverTrigger Trigger = "hover"
)

type Placement string

const (
	Top    Placement = "top"
	Bottom Placement = "bottom"
	Left   Placement = "left"
	Right  Placement = "right"
)

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Type                            Type
	Shape                           Shape
	Icon, Content                   content.Node
	// Description is deprecated; Content takes precedence unless nullish.
	Description content.Node
	// Tooltip accepts tooltip.Props, content.Node, or a scalar title.
	Tooltip any
	// Badge excludes its title, body, status and text fields at this boundary.
	Badge           *badge.Props
	Href, Target    string
	HTMLType        HTMLType
	Disabled        option.Value[bool]
	OnClick         event.Binding[Click]
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Style           semantic.Style
	ResolveSemantic semantic.Resolver
}

type GroupProps struct {
	Props
	Trigger Trigger
	Open    option.Value[bool]
	// OpenWhen reads a condition without writing the requested state back to its models.
	OpenWhen     state.Condition
	Bind         state.Binding[bool]
	OnOpenChange event.Binding[bool]
	CloseIcon    content.Node
	Placement    Placement
}

type BackTopProps struct {
	Props
	// Omitted targets use the button's ownerDocument. Missing element IDs stay null.
	Target                     container.Ref
	VisibilityHeight, Duration option.Value[float64]
	ShowProgress               bool
}
