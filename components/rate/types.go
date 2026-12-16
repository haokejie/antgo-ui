// Package rate provides star ratings with native pointer, keyboard and focus behavior.
package rate

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

type Change = float64
type HoverChange = value.Value
type Focus struct{}
type Blur struct{}
type KeyDown = event.DOMEvent
type MouseEnter = event.DOMEvent
type MouseLeave = event.DOMEvent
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
	if a.ref.ID() == "" {
		return nil, fmt.Errorf("rate: zero Ref")
	}
	return event.NewCommand[any](a.kind, a.ref.ID(), nil).JSON(ctx)
}

type CharacterInfo struct {
	Value                        value.Value
	Index, Count                 int
	PrefixCls                    string
	AllowHalf, Disabled, Focused bool
}
type CharacterFunc func(CharacterInfo) content.Node
type Role struct {
	Index int
	Half  string
}
type roleKey struct{}

// CharacterRole identifies the two real character owners; it supplies no dynamic value store.
func CharacterRole(ctx context.Context) (Role, bool) {
	role, ok := ctx.Value(roleKey{}).(Role)
	return role, ok
}

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Value, DefaultValue             option.Value[float64]
	Bind                            state.Binding[float64]
	Count                           option.Value[int]
	AllowHalf                       bool
	AllowClear, Keyboard            option.Value[bool]
	Disabled                        option.Value[bool]
	DisabledWhen                    state.Condition
	AutoFocus                       bool
	TabIndex                        option.Value[int]
	Size                            config.Size
	// Character accepts content.Node or CharacterFunc. Nil/undefined uses StarFilled.
	Character any
	// CharacterRender replaces the complete li and overrides the built-in Tooltip wrapper.
	CharacterRender func(content.Node, CharacterInfo) content.Node
	// Tooltips distinguishes nil (no wrapper) from an explicit empty list (one empty Tooltip per star).
	Tooltips      []any
	OnChange      event.Binding[Change]
	OnHoverChange event.Binding[HoverChange]
	OnFocus       event.Binding[Focus]
	OnBlur        event.Binding[Blur]
	OnKeyDown     event.Binding[KeyDown]
	OnMouseEnter  event.Binding[MouseEnter]
	OnMouseLeave  event.Binding[MouseLeave]
	Style         semantic.Style
}

// Tooltip is accepted directly in Props.Tooltips alongside strings and nil entries.
type Tooltip = tooltip.Props
