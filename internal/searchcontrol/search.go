// Package searchcontrol describes the immediate control cloned by Input.Search.
// It does not own input values, event bindings or a second rendering registry.
package searchcontrol

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

type Override struct {
	ID, Class, Size      string
	RawID                string
	Variant              string
	Variants             []string
	Disabled             bool
	DisabledWhen         state.Condition
	Loading              bool
	Standard, WithButton bool
	Semantics            []protocol.SemanticState
}

type Clone struct {
	Component templ.Component
	ID, Kind  string
}

// Element is implemented by immutable native and Button declarations. Arbitrary
// templ output is opaque and is never rendered and parsed to guess its identity.
type Element interface {
	AntGoSearchClone(Override) (Clone, bool, error)
}

func Condition(a, b state.Condition) state.Condition {
	if !a.IsSet() {
		return b
	}
	if !b.IsSet() {
		return a
	}
	return state.Any(a, b)
}

type Control struct {
	Owner, Input, Kind string
}
type contextKey struct{}

func With(ctx context.Context, control Control) context.Context {
	return context.WithValue(ctx, contextKey{}, &control)
}
func Consume(ctx context.Context) (context.Context, *Control) {
	control, _ := ctx.Value(contextKey{}).(*Control)
	return context.WithValue(ctx, contextKey{}, (*Control)(nil)), control
}
func (control *Control) Attributes() templ.Attributes {
	if control == nil {
		return nil
	}
	return templ.Attributes{
		"data-antgo-search-control":       control.Kind,
		"data-antgo-search-control-owner": control.Owner,
		"data-antgo-search-control-input": control.Input,
	}
}

// Presentation passes a standard Search's finite local Button props to its
// immediate Button. It never owns another component or an input value.
type presentationKey struct{}

func WithPresentation(ctx context.Context, p Override) context.Context {
	return context.WithValue(ctx, presentationKey{}, &p)
}
func ConsumePresentation(ctx context.Context) (context.Context, *Override) {
	p, _ := ctx.Value(presentationKey{}).(*Override)
	return context.WithValue(ctx, presentationKey{}, (*Override)(nil)), p
}
