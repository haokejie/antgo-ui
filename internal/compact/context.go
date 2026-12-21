// Package compact carries immutable layout context independently of theme scopes.
package compact

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

type contextKey struct{}

func With(ctx context.Context, state *protocol.CompactContext) context.Context {
	if state != nil {
		copy := *state
		state = &copy
	}
	return context.WithValue(ctx, contextKey{}, state)
}
func Current(ctx context.Context) *protocol.CompactContext {
	state, _ := ctx.Value(contextKey{}).(*protocol.CompactContext)
	if state == nil {
		return nil
	}
	copy := *state
	return &copy
}
func Validate(state *protocol.CompactContext) error {
	if state == nil {
		return nil
	}
	if state.Size != "" && state.Size != "small" && state.Size != "medium" && state.Size != "middle" && state.Size != "large" {
		return fmt.Errorf("compact: invalid size")
	}
	if state.Orientation != "horizontal" && state.Orientation != "vertical" {
		return fmt.Errorf("compact: invalid orientation")
	}
	return nil
}
func Attributes(state *protocol.CompactContext) templ.Attributes {
	attrs := templ.Attributes{}
	if state != nil {
		attrs["data-antgo-compact"] = state.Orientation
		attrs["data-antgo-compact-first"] = fmt.Sprint(state.First)
		attrs["data-antgo-compact-last"] = fmt.Sprint(state.Last)
	}
	return attrs
}
func Classes(prefix string, state *protocol.CompactContext, rtl bool) string {
	if state == nil {
		return ""
	}
	base := prefix + "-compact-"
	if state.Orientation == "vertical" {
		base += "vertical-"
	}
	return templ.Classes(base+"item", templ.KV(base+"first-item", state.First), templ.KV(base+"last-item", state.Last), templ.KV(base+"item-rtl", rtl)).String()
}
