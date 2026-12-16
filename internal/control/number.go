package control

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
)

// ValidateNumberBinding reuses the numeric-display source contract.
func ValidateNumberBinding(ctx context.Context, b *protocol.ValueBinding, component string) error {
	return validateDisplayBinding(ctx, b, "number", component, "percent")
}

// ValidateStringBinding admits only a present non-null string source for a
// display slot; nullable/missing models must use an explicit local projection.
func ValidateStringBinding(ctx context.Context, b *protocol.ValueBinding, component string) error {
	return validateDisplayBinding(ctx, b, "string", component, "slot")
}

// ValidateBooleanBinding admits a present non-null boolean visibility source.
func ValidateBooleanBinding(ctx context.Context, b *protocol.ValueBinding, component string) error {
	return validateDisplayBinding(ctx, b, "boolean", component, "visibility")
}
func validateDisplayBinding(ctx context.Context, b *protocol.ValueBinding, kind, component, role string) error {
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	model, err := scope.Model(b.Model)
	if err != nil {
		return err
	}
	data, err := codec.Data(model.Codec, model.Initial)
	if err != nil {
		return err
	}
	parts := make([]any, len(b.Path))
	for i, p := range b.Path {
		if err = json.Unmarshal(p, &parts[i]); err != nil {
			return err
		}
	}
	field, value, present, err := codec.At(model.Codec, data, parts)
	if err != nil {
		return err
	}
	if field.Kind != kind || field.Nullable != nil && *field.Nullable || !present || value == nil {
		return fmt.Errorf("%s: %s binding needs a present non-null %s", component, role, kind)
	}
	return nil
}
