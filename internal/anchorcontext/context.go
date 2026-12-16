// Package anchorcontext carries Anchor presentation through Go regions and tooltips.
package anchorcontext

import (
	"context"
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
)

type Frame = protocol.AnchorContext

type contextKey struct{}

func Clone(frame *Frame) *Frame {
	if frame == nil {
		return nil
	}
	copy := *frame
	copy.Semantics.ClassNames = maps.Clone(frame.Semantics.ClassNames)
	copy.Semantics.Styles = slices.Clone(frame.Semantics.Styles)
	for index := range copy.Semantics.Styles {
		copy.Semantics.Styles[index].Properties = maps.Clone(frame.Semantics.Styles[index].Properties)
		copy.Semantics.Styles[index].Order = slices.Clone(frame.Semantics.Styles[index].Order)
		copy.Semantics.Styles[index].NumberProperties = slices.Clone(frame.Semantics.Styles[index].NumberProperties)
	}
	return &copy
}

// With also accepts nil to explicitly clear an inherited Anchor.
func With(ctx context.Context, frame *Frame) context.Context {
	return context.WithValue(ctx, contextKey{}, Clone(frame))
}

func Clear(ctx context.Context) context.Context { return With(ctx, nil) }

func Current(ctx context.Context) *Frame {
	frame, _ := ctx.Value(contextKey{}).(*Frame)
	return Clone(frame)
}

func Validate(frame *Frame) error {
	if frame == nil {
		return nil
	}
	if frame.Owner == "" || strings.ContainsAny(frame.Owner, " \t\r\n\x00") {
		return fmt.Errorf("anchor: invalid context owner")
	}
	if frame.Direction != "vertical" && frame.Direction != "horizontal" {
		return fmt.Errorf("anchor: invalid context direction")
	}
	if frame.Semantics.Key != "static" {
		return fmt.Errorf("anchor: invalid context semantic state")
	}
	return semanticstyles.Validate([]protocol.SemanticState{frame.Semantics}, "root", "item", "itemTitle", "indicator")
}
