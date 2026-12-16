// Package autocompleteinput describes the actual input cloned by AutoComplete.
package autocompleteinput

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"

	"github.com/a-h/templ"
)

type Descriptor struct {
	ID, Root   string
	ValueOwned bool
	OwnedAttrs []string
}

type Override struct {
	ID, Root, Owner, Class, Value string
	Placeholder                   string
	Attrs                         templ.Attributes
	Style                         semantic.Style
	Disabled, ReadOnly, AutoFocus bool
	OnRender                      func(Descriptor) error
	ValueOwned                    bool
	OwnedAttrs                    []string
}

type Element interface {
	AntGoAutoCompleteClone(Override) (templ.Component, error)
}

func Clone(child templ.Component, override Override) (templ.Component, error) {
	if override.ID == "" || override.Root == "" || override.Owner == "" || override.OnRender == nil {
		return nil, fmt.Errorf("autocomplete: incomplete custom input owner")
	}
	declared, ok := child.(Element)
	if !ok || declared == nil {
		return nil, fmt.Errorf("autocomplete: custom input must be an Input or TextArea declaration")
	}
	override.Attrs = maps.Clone(override.Attrs)
	override.Style = maps.Clone(override.Style)
	return declared.AntGoAutoCompleteClone(override)
}

type presentationKey struct{}

func With(ctx context.Context, override *Override) context.Context {
	return context.WithValue(ctx, presentationKey{}, override)
}

func Consume(ctx context.Context) (context.Context, *Override) {
	current, _ := ctx.Value(presentationKey{}).(*Override)
	return context.WithValue(ctx, presentationKey{}, (*Override)(nil)), current
}
