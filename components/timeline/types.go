// Package timeline displays chronological items using the shared Steps structure.
package timeline

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/steps"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/semantic"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type Mode string
type Placement = Mode
type Position = Mode
type Orientation = steps.Orientation

const (
	Start      Mode = "start"
	End        Mode = "end"
	Alternate  Mode = "alternate"
	Left       Mode = "left"
	Right      Mode = "right"
	Horizontal      = steps.Horizontal
	Vertical        = steps.Vertical
)

type Item struct {
	Key                  key.Value
	Title, Content, Icon content.Node
	// Label, Children, Dot and Position are deprecated aliases.
	Label, Children, Dot content.Node
	Position             Position
	Placement            Placement
	Loading              bool
	Color, Class         string
	Style                semantic.Style
	ClassNames           semantic.ClassNames
	Styles               semantic.Styles
	Attrs                templ.Attributes
	Events               event.DOMEvents
	status               steps.Status
}

// Status reports the derived state on items received by a semantic resolver.
// Loading controls the input state; callers do not override it independently.
func (item Item) Status() steps.Status { return item.status }

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Items                           []Item
	Mode                            Mode
	Orientation                     Orientation
	Variant                         config.Variant
	// TitleSpan accepts nil, a finite number, or a CSS string.
	TitleSpan       any
	Pending         content.Node
	PendingDot      content.Node
	Reverse         bool
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Style           semantic.Style
	ResolveSemantic semantic.Resolver
}
