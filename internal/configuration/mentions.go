package configuration

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/semantic"
)

type MentionsConfig struct {
	semantic.Config
	Variant    variantcontext.Variant
	AllowClear any
}

func MentionsSemanticParts() []string { return []string{"root", "textarea", "popup", "suffix"} }

func EncodeMentions(value *MentionsConfig) (*protocol.MentionsDefaults, error) {
	if value == nil {
		return nil, nil
	}
	clear, err := InputClear(value.AllowClear)
	if err != nil {
		return nil, fmt.Errorf("config: Mentions: %w", err)
	}
	if clear != nil && clear.Disabled.IsNull() {
		return nil, fmt.Errorf("config: Mentions clear disabled cannot be null")
	}
	encoded, err := EncodeInput(&InputConfig{Config: value.Config, Variant: value.Variant, AllowClear: value.AllowClear})
	if err != nil {
		return nil, err
	}
	return &protocol.MentionsDefaults{Semantic: encoded.Semantic, Variant: encoded.Variant, AllowClear: encoded.AllowClear}, nil
}

func DecodeMentions(value *protocol.MentionsDefaults) (*MentionsConfig, error) {
	if value == nil {
		return nil, nil
	}
	decoded, err := DecodeInput(&protocol.InputDefaults{Semantic: value.Semantic, Variant: value.Variant, AllowClear: value.AllowClear})
	if err != nil {
		return nil, err
	}
	return &MentionsConfig{Config: decoded.Config, Variant: decoded.Variant, AllowClear: decoded.AllowClear}, nil
}

func validateMentions(value *protocol.MentionsDefaults) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateDefaults(&value.Semantic, MentionsSemanticParts()...); err != nil {
		return err
	}
	if value.Variant != "" && !variantcontext.Valid(variantcontext.Variant(value.Variant)) {
		return fmt.Errorf("config: invalid Mentions variant")
	}
	_, err := DecodeMentions(value)
	return err
}

func validateMentionsReferences(ctx context.Context, value *protocol.MentionsDefaults) error {
	if value == nil {
		return nil
	}
	if err := semanticstyles.ValidateReference(ctx, &value.Semantic, "Mentions"); err != nil {
		return err
	}
	if value.AllowClear != nil && value.AllowClear.Icon != nil {
		icon, err := contents.Decode(value.AllowClear.Icon)
		if err != nil {
			return err
		}
		if icon.Kind() == "ref" {
			return contents.Registry(ctx).Validate(icon.Reference())
		}
	}
	return nil
}
