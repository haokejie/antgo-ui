// Package menucontext carries the private Menu override used by Dropdown.
package menucontext

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"slices"
)

type Frame struct {
	Primitive                              bool
	PrefixCls, RootClass, Mode, ClickOwner string
	Selectable                             *bool
	OmitDirection                          bool
	SuppressStructuralStyle                bool
	ClassNames                             semantic.ClassNames
	OrderedStyles                          []protocol.SemanticStyle
	ActiveKey                              option.Value[string]
	ExpandIcon                             content.Node
}

type contextKey struct{}

func Clone(frame *Frame) *Frame {
	if frame == nil {
		return nil
	}
	copy := *frame
	if frame.Selectable != nil {
		value := *frame.Selectable
		copy.Selectable = &value
	}
	copy.ClassNames = maps.Clone(frame.ClassNames)
	copy.OrderedStyles = slices.Clone(frame.OrderedStyles)
	for i := range copy.OrderedStyles {
		copy.OrderedStyles[i].Properties = maps.Clone(frame.OrderedStyles[i].Properties)
		copy.OrderedStyles[i].Order = slices.Clone(frame.OrderedStyles[i].Order)
		copy.OrderedStyles[i].NumberProperties = slices.Clone(frame.OrderedStyles[i].NumberProperties)
	}
	return &copy
}

func With(ctx context.Context, frame Frame) context.Context {
	return context.WithValue(ctx, contextKey{}, Clone(&frame))
}

// Consume clears the override for this Menu's descendants; sibling menus retain
// their own copy of the parent's override, as with the native context provider.
func Consume(ctx context.Context) (context.Context, *Frame) {
	frame, _ := ctx.Value(contextKey{}).(*Frame)
	return context.WithValue(ctx, contextKey{}, (*Frame)(nil)), Clone(frame)
}

func Validate(frame *Frame) error {
	if frame == nil {
		return nil
	}
	if frame.Mode != "" && frame.Mode != "vertical" && frame.Mode != "inline" && frame.Mode != "horizontal" {
		return fmt.Errorf("menu: invalid override mode")
	}
	if frame.ActiveKey.IsNull() {
		return fmt.Errorf("menu: null override active key")
	}
	if err := frame.ExpandIcon.Validate(); err != nil {
		return err
	}
	return semanticstyles.Validate([]protocol.SemanticState{{Key: "override", ClassNames: frame.ClassNames, Styles: frame.OrderedStyles}}, "root", "item", "itemTitle", "itemIcon", "itemContent", "subMenu.item", "subMenu.itemTitle", "subMenu.itemIcon", "subMenu.itemContent")
}
