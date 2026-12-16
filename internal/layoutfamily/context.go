// Package layoutfamily passes ordered list styles to the existing layout renderer.
package layoutfamily

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"maps"
	"slices"
)

type Frame struct {
	OrderedStyles []protocol.SemanticStyle
	Attributes    templ.Attributes
}
type contextKey struct{}

func clone(frame *Frame) *Frame {
	if frame == nil {
		return nil
	}
	copy := *frame
	copy.Attributes = maps.Clone(frame.Attributes)
	copy.OrderedStyles = slices.Clone(frame.OrderedStyles)
	for i := range copy.OrderedStyles {
		copy.OrderedStyles[i].Properties = maps.Clone(frame.OrderedStyles[i].Properties)
		copy.OrderedStyles[i].Order = slices.Clone(frame.OrderedStyles[i].Order)
		copy.OrderedStyles[i].NumberProperties = slices.Clone(frame.OrderedStyles[i].NumberProperties)
	}
	return &copy
}

func With(ctx context.Context, frame Frame) context.Context {
	return context.WithValue(ctx, contextKey{}, clone(&frame))
}
func Consume(ctx context.Context) (context.Context, *Frame) {
	frame, _ := ctx.Value(contextKey{}).(*Frame)
	return context.WithValue(ctx, contextKey{}, (*Frame)(nil)), clone(frame)
}
func Validate(frame *Frame) error {
	if frame == nil {
		return nil
	}
	return semanticstyles.Validate([]protocol.SemanticState{{Key: "adapter", ClassNames: map[string]string{}, Styles: frame.OrderedStyles}}, "root")
}
