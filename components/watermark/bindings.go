package watermark

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/colorpicker"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/state"
)

// Bindings links individual display properties to browser state. A bound
// property cannot also have a static value. Nil spacing values use the
// default gap or half the current gap on that axis.
type Bindings struct {
	Content                           state.Binding[string]
	Color                             state.Binding[colorpicker.Color]
	FontSize, Rotate, ZIndex          state.Binding[float64]
	GapX, GapY, OffsetLeft, OffsetTop state.Binding[*float64]
}

func bind[T any](ctx context.Context, source state.Binding[T], declared bool, name string, dest **protocol.ValueBinding) error {
	if !source.IsSet() {
		return nil
	}
	if declared {
		return fmt.Errorf("watermark: Bind.%s conflicts with its static value", name)
	}
	raw, initial, err := source.Source(ctx)
	if err != nil {
		return fmt.Errorf("watermark: Bind.%s: %w", name, err)
	}
	b, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	if err != nil {
		return err
	}
	switch v := any(initial).(type) {
	case string:
		err = control.ValidateStringBinding(ctx, &b, "watermark")
	case float64:
		if !finite(v) {
			return fmt.Errorf("watermark: Bind.%s requires a finite safe number", name)
		}
		err = control.ValidateNumberBinding(ctx, &b, "watermark")
	case *float64:
		if v != nil && !finite(*v) {
			return fmt.Errorf("watermark: Bind.%s requires a finite safe number or nil", name)
		}
	case colorpicker.Color:
		if v.IsNull() || v.IsUndefined() {
			return fmt.Errorf("watermark: Bind.Color requires a color")
		}
	}
	if err != nil {
		return fmt.Errorf("watermark: Bind.%s: %w", name, err)
	}
	*dest = &b
	return nil
}

func bindings(ctx context.Context, p Props) (*protocol.WatermarkBindings, error) {
	b := p.Bind
	var out protocol.WatermarkBindings
	if err := bind(ctx, b.Content, p.Content != nil, "Content", &out.Content); err != nil {
		return nil, err
	}
	if err := bind(ctx, b.Color, p.Font.Color != nil, "Color", &out.Color); err != nil {
		return nil, err
	}
	if err := bind(ctx, b.FontSize, p.Font.FontSize != nil, "FontSize", &out.FontSize); err != nil {
		return nil, err
	}
	if err := bind(ctx, b.Rotate, p.Rotate.IsSet(), "Rotate", &out.Rotate); err != nil {
		return nil, err
	}
	if err := bind(ctx, b.ZIndex, p.ZIndex.IsSet(), "ZIndex", &out.ZIndex); err != nil {
		return nil, err
	}
	if err := bind(ctx, b.GapX, len(p.Gap) > 0, "GapX", &out.GapX); err != nil {
		return nil, err
	}
	if err := bind(ctx, b.GapY, len(p.Gap) > 1, "GapY", &out.GapY); err != nil {
		return nil, err
	}
	if err := bind(ctx, b.OffsetLeft, len(p.Offset) > 0, "OffsetLeft", &out.OffsetLeft); err != nil {
		return nil, err
	}
	if err := bind(ctx, b.OffsetTop, len(p.Offset) > 1, "OffsetTop", &out.OffsetTop); err != nil {
		return nil, err
	}
	if out == (protocol.WatermarkBindings{}) {
		return nil, nil
	}
	return &out, nil
}
