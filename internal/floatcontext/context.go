// Package floatcontext carries group presentation through Go fragments.
package floatcontext

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"maps"
	"slices"
)

type contextKey struct{}

func Clone(frame *protocol.FloatGroupContext) *protocol.FloatGroupContext {
	if frame == nil {
		return nil
	}
	copy := *frame
	copy.ClassNames = maps.Clone(frame.ClassNames)
	copy.Styles = slices.Clone(frame.Styles)
	for i := range copy.Styles {
		copy.Styles[i].Properties = maps.Clone(frame.Styles[i].Properties)
		copy.Styles[i].Order = slices.Clone(frame.Styles[i].Order)
		copy.Styles[i].NumberProperties = slices.Clone(frame.Styles[i].NumberProperties)
	}
	return &copy
}
func With(ctx context.Context, frame *protocol.FloatGroupContext) context.Context {
	return context.WithValue(ctx, contextKey{}, Clone(frame))
}
func Current(ctx context.Context) *protocol.FloatGroupContext {
	frame, _ := ctx.Value(contextKey{}).(*protocol.FloatGroupContext)
	return Clone(frame)
}
func Validate(frame *protocol.FloatGroupContext) error {
	if frame == nil {
		return nil
	}
	if frame.Shape != "circle" && frame.Shape != "square" {
		return fmt.Errorf("floatbutton: invalid group shape context")
	}
	return semanticstyles.Validate([]protocol.SemanticState{{Key: "group", ClassNames: frame.ClassNames, Styles: frame.Styles}}, "root", "icon", "content")
}
