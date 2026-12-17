package configuration

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/semantic"
)

type DatePickerConfig struct {
	semantic.Config
	Variant variantcontext.Variant
	Suffix  content.Node
	// Deprecated: use Suffix.
	SuffixIcon content.Node
	AllowClear any
	ClearIcon  content.Node
}

func DatePickerSemanticParts() []string {
	return []string{"root", "prefix", "input", "suffix", "popup.root", "popup.header", "popup.body", "popup.content", "popup.item", "popup.footer", "popup.container"}
}

func EncodeDatePicker(value *DatePickerConfig) (*protocol.DatePickerDefaults, error) {
	return encodePicker(value, "DatePicker")
}

func TimePickerSemanticParts() []string {
	return []string{"root", "prefix", "input", "suffix", "popup.root", "popup.content", "popup.item", "popup.footer", "popup.container"}
}

func EncodeTimePicker(value *DatePickerConfig) (*protocol.DatePickerDefaults, error) {
	return encodePicker(value, "TimePicker")
}

func encodePicker(value *DatePickerConfig, name string) (*protocol.DatePickerDefaults, error) {
	if value == nil {
		return nil, nil
	}
	clear, err := InputClear(value.AllowClear)
	if err != nil {
		return nil, fmt.Errorf("config: %s: %w", name, err)
	}
	if clear != nil && clear.Disabled.IsNull() {
		return nil, fmt.Errorf("config: %s clear disabled cannot be null", name)
	}
	slots, err := semanticstyles.DatePickerSlots(semantic.Slots{ClassNames: value.ClassNames, Styles: value.Styles})
	if err != nil {
		return nil, err
	}
	settings := value.Config
	settings.ClassNames, settings.Styles = slots.ClassNames, slots.Styles
	base, err := EncodeInput(&InputConfig{Config: settings, Variant: value.Variant, AllowClear: value.AllowClear})
	if err != nil {
		return nil, err
	}
	suffix, err := contents.Encode(value.Suffix)
	if err != nil {
		return nil, err
	}
	suffixIcon, err := contents.Encode(value.SuffixIcon)
	if err != nil {
		return nil, err
	}
	icon, err := contents.Encode(value.ClearIcon)
	if err != nil {
		return nil, err
	}
	return &protocol.DatePickerDefaults{Semantic: base.Semantic, Variant: base.Variant, AllowClear: base.AllowClear, Suffix: suffix, SuffixIcon: suffixIcon, ClearIcon: icon}, nil
}

func DecodeDatePicker(value *protocol.DatePickerDefaults) (*DatePickerConfig, error) {
	if value == nil {
		return nil, nil
	}
	base, err := DecodeInput(&protocol.InputDefaults{Semantic: value.Semantic, Variant: value.Variant, AllowClear: value.AllowClear})
	if err != nil {
		return nil, err
	}
	suffix, err := contents.Decode(value.Suffix)
	if err != nil {
		return nil, err
	}
	suffixIcon, err := contents.Decode(value.SuffixIcon)
	if err != nil {
		return nil, err
	}
	icon, err := contents.Decode(value.ClearIcon)
	if err != nil {
		return nil, err
	}
	return &DatePickerConfig{Config: base.Config, Variant: base.Variant, AllowClear: base.AllowClear, Suffix: suffix, SuffixIcon: suffixIcon, ClearIcon: icon}, nil
}

func DecodeTimePicker(value *protocol.DatePickerDefaults) (*DatePickerConfig, error) {
	return DecodeDatePicker(value)
}

func validateDatePicker(value *protocol.DatePickerDefaults) error {
	return validatePicker(value, "DatePicker", DatePickerSemanticParts())
}

func validateTimePicker(value *protocol.DatePickerDefaults) error {
	return validatePicker(value, "TimePicker", TimePickerSemanticParts())
}

func validatePicker(value *protocol.DatePickerDefaults, name string, parts []string) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateDefaults(&value.Semantic, parts...); err != nil {
		return err
	}
	if value.Variant != "" && !variantcontext.Valid(variantcontext.Variant(value.Variant)) {
		return fmt.Errorf("config: invalid %s variant", name)
	}
	_, err := DecodeDatePicker(value)
	return err
}

func validateDatePickerReferences(ctx context.Context, value *protocol.DatePickerDefaults) error {
	return validatePickerReferences(ctx, value, "DatePicker")
}

func validateTimePickerReferences(ctx context.Context, value *protocol.DatePickerDefaults) error {
	return validatePickerReferences(ctx, value, "TimePicker")
}

func validatePickerReferences(ctx context.Context, value *protocol.DatePickerDefaults, name string) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateReference(ctx, &value.Semantic, name); err != nil {
		return err
	}
	icons := []*protocol.ContentNode{value.Suffix, value.SuffixIcon, value.ClearIcon}
	if value.AllowClear != nil {
		icons = append(icons, value.AllowClear.Icon)
	}
	for _, raw := range icons {
		icon, err := contents.Decode(raw)
		if err != nil {
			return err
		}
		if icon.Kind() == "ref" {
			if err := contents.Registry(ctx).Validate(icon.Reference()); err != nil {
				return err
			}
		}
	}
	return nil
}
