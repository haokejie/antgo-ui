package configuration

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

// ColorPickerConfig is a whole-object Provider override of semantics and arrow.
type ColorPickerConfig struct {
	semantic.Config
	Arrow, PointAtCenter option.Value[bool]
}

func ColorPickerSemanticParts() []string {
	return []string{"root", "body", "content", "description", "popup.root", "popup.container"}
}

func EncodeColorPicker(value *ColorPickerConfig) (*protocol.ColorPickerDefaults, error) {
	if value == nil {
		return nil, nil
	}
	slots, err := semanticstyles.ColorPickerSlots(semantic.Slots{ClassNames: value.ClassNames, Styles: value.Styles})
	if err != nil {
		return nil, err
	}
	config := value.Config
	config.ClassNames, config.Styles = slots.ClassNames, slots.Styles
	out := &protocol.ColorPickerDefaults{Semantic: *semanticstyles.Encode(&config)}
	for _, field := range []struct {
		value  option.Value[bool]
		target **bool
	}{{value.Arrow, &out.Arrow}, {value.PointAtCenter, &out.PointAtCenter}} {
		if field.value.IsNull() {
			return nil, fmt.Errorf("colorpicker: arrow options cannot be null")
		}
		if v, ok := field.value.Get(); ok {
			*field.target = &v
		}
	}
	return out, validateColorPicker(out)
}

func DecodeColorPicker(value *protocol.ColorPickerDefaults) *ColorPickerConfig {
	if value == nil {
		return nil
	}
	out := &ColorPickerConfig{Config: *semanticstyles.Decode(&value.Semantic)}
	if value.Arrow != nil {
		out.Arrow = option.Some(*value.Arrow)
	}
	if value.PointAtCenter != nil {
		out.PointAtCenter = option.Some(*value.PointAtCenter)
	}
	return out
}

func validateColorPicker(value *protocol.ColorPickerDefaults) error {
	if value == nil {
		return nil
	}
	if _, invalid := value.Semantic.ClassNames["popupOverlayInner"]; invalid {
		return fmt.Errorf("colorpicker: popupOverlayInner is a style alias only")
	}
	return semanticstyles.ValidateDefaults(&value.Semantic, append(ColorPickerSemanticParts(), "popupOverlayInner")...)
}

func validateColorPickerReferences(ctx context.Context, value *protocol.ColorPickerDefaults) error {
	if value == nil {
		return nil
	}
	return semanticstyles.ValidateReference(ctx, &value.Semantic, "ColorPicker")
}
