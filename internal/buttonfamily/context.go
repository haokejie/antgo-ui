// Package buttonfamily adapts component-owned Button roots without a second controller.
package buttonfamily

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"maps"
	"slices"
)

type Frame struct {
	Component            string
	SkipProviderSemantic bool
	TransientLoading     bool
	TransientDisabled    bool
	Attributes           templ.Attributes
	OrderedStyles        []protocol.SemanticStyle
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
	if frame.Component != "button" && frame.Component != "floatbutton" {
		return fmt.Errorf("button: invalid component family")
	}
	return semanticstyles.Validate([]protocol.SemanticState{{Key: "adapter", ClassNames: map[string]string{}, Styles: frame.OrderedStyles}}, "root", "icon", "content")
}
