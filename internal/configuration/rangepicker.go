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

// RangePickerConfig supplements DatePicker/TimePicker semantics with range defaults.
type RangePickerConfig struct {
	Class     string
	Style     semantic.Style
	Variant   variantcontext.Variant
	Separator content.Node
}

func EncodeRangePicker(value *RangePickerConfig) (*protocol.RangePickerDefaults, error) {
	if value == nil {
		return nil, nil
	}
	separator, err := contents.Encode(value.Separator)
	if err != nil {
		return nil, err
	}
	out := &protocol.RangePickerDefaults{Class: value.Class, Style: semanticstyles.MergeStyle(value.Style), Variant: string(value.Variant), Separator: separator}
	return out, validateRangePicker(out)
}

func DecodeRangePicker(value *protocol.RangePickerDefaults) (*RangePickerConfig, error) {
	if value == nil {
		return nil, nil
	}
	separator, err := contents.Decode(value.Separator)
	if err != nil {
		return nil, err
	}
	return &RangePickerConfig{Class: value.Class, Style: semanticstyles.MergeStyle(value.Style), Variant: variantcontext.Variant(value.Variant), Separator: separator}, nil
}

func validateRangePicker(value *protocol.RangePickerDefaults) error {
	if value == nil {
		return nil
	}
	if value.Variant != "" && !variantcontext.Valid(variantcontext.Variant(value.Variant)) {
		return fmt.Errorf("config: invalid RangePicker variant")
	}
	if err := semanticstyles.ValidateDefaults(&protocol.SemanticDefaults{Class: value.Class, Style: value.Style}, "root"); err != nil {
		return err
	}
	_, err := DecodeRangePicker(value)
	return err
}

func validateRangePickerReferences(ctx context.Context, value *protocol.RangePickerDefaults) error {
	if value == nil {
		return nil
	}
	separator, err := contents.Decode(value.Separator)
	if err != nil {
		return err
	}
	if separator.Kind() == "ref" {
		return contents.Registry(ctx).Validate(separator.Reference())
	}
	return nil
}
