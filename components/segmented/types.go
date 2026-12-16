// Package segmented provides a typed, single-choice segmented control.
package segmented

import (
	"context"
	"encoding/json"
	"fmt"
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

func NewRef(id string) Ref        { return Ref{id: id} }
func (r Ref) ID() string          { return r.id }
func (r Ref) Focus() event.Action { return refAction{r, "component.focus"} }
func (r Ref) Blur() event.Action  { return refAction{r, "component.blur"} }

type refAction struct {
	ref  Ref
	kind string
}

func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.ref.id == "" {
		return nil, fmt.Errorf("segmented: zero Ref")
	}
	return event.NewCommand[any](a.kind, a.ref.id, nil).JSON(ctx)
}

type Orientation string

const (
	Horizontal Orientation = "horizontal"
	Vertical   Orientation = "vertical"
)

type Shape string

const (
	Default Shape = "default"
	Round   Shape = "round"
)

type Option[T any] struct {
	Value       T
	Label, Icon content.Node
	Disabled    bool
	Class       string
	Title       option.Value[string]
	// Tooltip accepts nil, a string, or tooltip.Props. It forwards to the
	// existing Tooltip producer with this option's label as its real trigger.
	Tooltip any
	raw     bool
}

// Values gives primitive options the native scalar label/title conversion.
// An explicit Option with an omitted Label remains an unlabelled option.
func Values[T any](values ...T) []Option[T] {
	options := make([]Option[T], len(values))
	for i, value := range values {
		options[i] = Option[T]{Value: value, raw: true}
	}
	return options
}

type Props[T any] struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Options                         []Option[T]
	Value, DefaultValue             option.Value[T]
	Bind                            state.Binding[T]
	Name                            option.Value[string]
	Disabled                        option.Value[bool]
	DisabledWhen                    state.Condition
	Block                           bool
	Size                            config.Size
	Shape                           Shape
	Orientation                     Orientation
	Vertical                        option.Value[bool]
	MotionName                      string
	OnChange                        event.Binding[T]
	ClassNames                      semantic.ClassNames
	Styles                          semantic.Styles
	Style                           semantic.Style
	ResolveSemantic                 semantic.Resolver
}
