package configuration

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/semantic"
)

// InputNumberConfig replaces inherited semantic and variant defaults as a whole.
type InputNumberConfig struct {
	semantic.Config
	AllowClear any
	Variant    variantcontext.Variant
}

func EncodeInputNumber(value *InputNumberConfig) (*protocol.InputNumberDefaults, error) {
	if value == nil {
		return nil, nil
	}
	if value.Variant != "" && !variantcontext.Valid(value.Variant) {
		return nil, fmt.Errorf("config: invalid InputNumber variant")
	}
	input, err := EncodeInput(&InputConfig{AllowClear: value.AllowClear})
	if err != nil {
		return nil, err
	}
	return &protocol.InputNumberDefaults{AllowClear: input.AllowClear, Semantic: *semanticstyles.Encode(&value.Config), Variant: string(value.Variant)}, nil
}

func DecodeInputNumber(value *protocol.InputNumberDefaults) (*InputNumberConfig, error) {
	if value == nil {
		return nil, nil
	}
	if value.Variant != "" && !variantcontext.Valid(variantcontext.Variant(value.Variant)) {
		return nil, fmt.Errorf("config: invalid InputNumber variant")
	}
	input, err := DecodeInput(&protocol.InputDefaults{AllowClear: value.AllowClear})
	if err != nil {
		return nil, err
	}
	return &InputNumberConfig{AllowClear: input.AllowClear, Config: *semanticstyles.Decode(&value.Semantic), Variant: variantcontext.Variant(value.Variant)}, nil
}
