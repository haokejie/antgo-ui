// Package popupfamily provides the closed internal policies consumed by the
// single anchored popup renderer. Application data cannot add a new family.
package popupfamily

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

type Popover struct {
	Prepare    func(context.Context) (Popover, error)
	Semantics  []protocol.SemanticState
	Overlay    protocol.PopoverOverlay
	Popconfirm *protocol.PopconfirmConfig
	Unique     bool
	Render     func(context.Context, string, string) (templ.Component, error)
}
type marker struct{}

func WithPopover(ctx context.Context, p Popover) context.Context {
	return context.WithValue(ctx, marker{}, p)
}
func Current(ctx context.Context) (Popover, bool) {
	p, ok := ctx.Value(marker{}).(Popover)
	return p, ok
}

// Children of the overlay/trigger are ordinary components, not family adapters.
func Clear(ctx context.Context) context.Context { return context.WithValue(ctx, marker{}, nil) }
