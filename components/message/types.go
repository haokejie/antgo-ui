// Package message provides global and contextual transient feedback.
package message

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

type Type string

const (
	SuccessType Type = "success"
	InfoType    Type = "info"
	WarningType Type = "warning"
	ErrorType   Type = "error"
	LoadingType Type = "loading"
)

// Duration preserves seconds, false and null. Omission inherits the Holder's
// default, which is three seconds; false/null/zero disable automatic closing.
type Duration = option.Value[any]
type StackConfig struct{ Threshold option.Value[float64] }

// Click and Close identify the actual notice, including generated keys.
type Click struct {
	Key   value.Value    `json:"key"`
	Type  Type           `json:"type"`
	Event event.DOMEvent `json:"event"`
}
type Close struct {
	Key  value.Value `json:"key"`
	Type Type        `json:"type"`
}

type Args struct {
	Key             key.Value
	Content, Icon   content.Node
	Type            Type
	Duration        Duration
	PauseOnHover    option.Value[bool]
	Class, Role     string
	Attrs           templ.Attributes
	Style           semantic.Style
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	ResolveSemantic semantic.Resolver
	OnClick         event.Binding[Click]
	OnClose         event.Binding[Close]
}

type HolderProps struct {
	ID, PrefixCls  string
	Ref            Ref
	Key            key.Value
	TransitionName option.Value[string]
	// Top accepts a CSS length string or a finite number of pixels; nil uses 8.
	Top               any
	MaxCount          option.Value[float64]
	Duration          Duration
	PauseOnHover, RTL option.Value[bool]
	GetContainer      any
	// Stack accepts bool or StackConfig. Its default is false.
	Stack           any
	BindStack       state.Binding[bool]
	BindThreshold   state.Binding[float64]
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	ResolveSemantic semantic.Resolver
	Sources         []Args
	renderer        *rendererState
}

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

type Role struct {
	Owner string
	Key   key.Value
	Part  string
}
type roleKey struct{}

// ContentRole identifies a finite Go content/icon source during preparation.
func ContentRole(ctx context.Context) (Role, bool) {
	r, ok := ctx.Value(roleKey{}).(Role)
	return r, ok
}
