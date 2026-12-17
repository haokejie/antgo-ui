// Package steps displays ordered stages and notifies callers of step requests.
package steps

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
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

type Type string
type Status string
type Orientation string
type Placement = Orientation

const (
	Default    Type   = "default"
	Dot        Type   = "dot"
	Inline     Type   = "inline"
	Navigation Type   = "navigation"
	Panel      Type   = "panel"
	Wait       Status = "wait"
	Process    Status = "process"
	Finish     Status = "finish"
	Error      Status = "error"

	Horizontal Orientation = "horizontal"
	Vertical   Orientation = "vertical"

	TitleHorizontal Placement = "horizontal"
	TitleVertical   Placement = "vertical"
)

type Item struct {
	Key                                         key.Value
	Title, SubTitle, Content, Description, Icon content.Node
	Disabled                                    bool
	Status                                      Status
	Class                                       string
	Style                                       semantic.Style
	ClassNames                                  semantic.ClassNames
	Styles                                      semantic.Styles
	Attrs                                       templ.Attributes
	Events                                      event.DOMEvents
	OnClick                                     event.Binding[event.DOMEvent]
}

// IconProps describes the existing item-icon element, including its item styles.
type IconProps struct {
	Content content.Node
	Class   string
	Style   semantic.Style
	Attrs   templ.Attributes
}

type IconRenderInfo struct {
	Index  float64
	Active bool
	Item   Item
	Icon   func(IconProps) content.Node
}

type IconRender = func(content.Node, IconRenderInfo) content.Node

type ProgressDotInfo struct {
	Index                       float64
	Status                      Status
	Title, Description, Content content.Node
}

// ProgressDotRender is the legacy progressDot function form.
type ProgressDotRender = func(content.Node, ProgressDotInfo) content.Node

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Items                           []Item
	Current                         option.Value[float64]
	Bind                            state.Binding[float64]
	Initial                         float64
	Type                            Type
	Orientation                     Orientation
	// Direction is deprecated; Orientation takes precedence.
	Direction      Orientation
	TitlePlacement Placement
	// LabelPlacement is deprecated; TitlePlacement takes precedence.
	LabelPlacement Placement
	Variant        config.Variant
	Size           config.Size
	Responsive     option.Value[bool]
	Ellipsis       bool
	Offset         float64
	Percent        option.Value[float64]
	MaxCount       option.Value[float64]
	// BindItemCount uses the first n Items, where n is an integer in [0,len(Items)].
	BindItemCount state.Binding[float64]
	Status        Status
	IconRender    IconRender
	// ProgressDot accepts nil, bool, or ProgressDotRender.
	ProgressDot     any
	OnChange        event.Binding[float64]
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Style           semantic.Style
	ResolveSemantic semantic.Resolver
}
