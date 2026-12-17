package control

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/state"
)

// StackBindings keeps Message and Notification holder declarations in sync.
func StackBindings(ctx context.Context, wire map[string]any, stack any, enabled state.Binding[bool], threshold state.Binding[float64]) error {
	if stack != nil && (enabled.IsSet() || threshold.IsSet()) {
		return fmt.Errorf("holder: Stack conflicts with BindStack or BindThreshold")
	}
	if enabled.IsSet() {
		raw, initial, err := enabled.Source(ctx)
		if err != nil {
			return err
		}
		b, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		if err != nil {
			return err
		}
		if err = ValidateBooleanBinding(ctx, &b, "holder"); err != nil {
			return err
		}
		wire["stackBinding"], wire["stack"] = b, initial
	}
	if threshold.IsSet() {
		raw, initial, err := threshold.Source(ctx)
		if err != nil {
			return err
		}
		b, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		if err != nil {
			return err
		}
		if err = ValidateNumberBinding(ctx, &b, "holder"); err != nil {
			return err
		}
		if !enabled.IsSet() {
			wire["stack"] = true
		}
		wire["thresholdBinding"], wire["threshold"] = b, initial
	}
	return nil
}
