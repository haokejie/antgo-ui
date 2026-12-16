// Package stepscontext lets Timeline reuse the Steps structure and rail rules.
package stepscontext

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"maps"
	"slices"
)

type Frame struct {
	RootTag, ItemTag, Component string
	SuppressProviderSemantic    bool
	RailFollowPrevStatus        bool
	ComponentPrefix             string
	Warnings                    []protocol.DevWarning
	OrderedStyles               []protocol.SemanticStyle
}

type contextKey struct{}

func Clone(frame *Frame) *Frame {
	if frame == nil {
		return nil
	}
	copy := *frame
	copy.Warnings = slices.Clone(frame.Warnings)
	copy.OrderedStyles = slices.Clone(frame.OrderedStyles)
	for i := range copy.OrderedStyles {
		copy.OrderedStyles[i].Properties = maps.Clone(frame.OrderedStyles[i].Properties)
		copy.OrderedStyles[i].Order = slices.Clone(frame.OrderedStyles[i].Order)
		copy.OrderedStyles[i].NumberProperties = slices.Clone(frame.OrderedStyles[i].NumberProperties)
	}
	return &copy
}

func With(ctx context.Context, frame *Frame) context.Context {
	return context.WithValue(ctx, contextKey{}, Clone(frame))
}

func Current(ctx context.Context) *Frame {
	frame, _ := ctx.Value(contextKey{}).(*Frame)
	return Clone(frame)
}

func Validate(frame *Frame) error {
	if frame == nil {
		return nil
	}
	if frame.RootTag != "div" && frame.RootTag != "ol" {
		return fmt.Errorf("steps: unsupported root tag")
	}
	if frame.ItemTag != "div" && frame.ItemTag != "li" {
		return fmt.Errorf("steps: unsupported item tag")
	}
	if frame.Component != "steps" && frame.Component != "timeline" {
		return fmt.Errorf("steps: unsupported component context")
	}
	return semanticstyles.Validate([]protocol.SemanticState{{Key: "adapter", ClassNames: map[string]string{}, Styles: frame.OrderedStyles}}, "root", "item", "itemWrapper", "itemIcon", "itemSection", "itemHeader", "itemTitle", "itemContent", "itemRail")
}
