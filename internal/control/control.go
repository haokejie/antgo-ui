// Package control shares field ownership and bindings between inputs and Form.
package control

import (
	"context"
	"fmt"

	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
)

func Resolve[T any](ctx context.Context, value, defaultValue option.Value[T], binding state.Binding[T], zero T) (T, bool, *protocol.ValueBinding, error) {
	if value.IsNull() || defaultValue.IsNull() {
		return zero, false, nil, fmt.Errorf("antgo: field does not accept null")
	}
	if value.IsSet() && defaultValue.IsSet() || binding.IsSet() && (value.IsSet() || defaultValue.IsSet()) {
		return zero, false, nil, fmt.Errorf("antgo: Value, DefaultValue and Bind are mutually exclusive")
	}
	if active(ctx) != nil {
		if binding.IsSet() || value.IsSet() || defaultValue.IsSet() {
			return zero, false, nil, fmt.Errorf("form: named field owns Value; Value/DefaultValue/Bind cannot be combined")
		}
		initial, source, err := fieldSource[T](ctx)
		return initial, true, source, err
	}
	if binding.IsSet() {
		raw, initial, err := binding.Source(ctx)
		if err != nil {
			return zero, false, nil, err
		}
		source, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		return initial, true, &source, err
	}
	if v, ok := value.Get(); ok {
		return v, true, nil, nil
	}
	return defaultValue.Or(zero), false, nil, nil
}
func Condition(ctx context.Context, condition state.Condition) (*protocol.Condition, bool, error) {
	if !condition.IsSet() {
		return nil, false, nil
	}
	data, initial, err := condition.Resolve(ctx)
	if err != nil {
		return nil, false, err
	}
	parsed, err := protocol.Decode[protocol.Condition]("Condition", data)
	return &parsed, initial, err
}
func Event[E any](ctx context.Context, binding event.Binding[E]) (*protocol.Binding, error) {
	if !binding.IsSet() {
		return nil, nil
	}
	data, err := binding.JSON(ctx)
	if err != nil {
		return nil, err
	}
	parsed, err := protocol.Decode[protocol.Binding]("Binding", data)
	return &parsed, err
}
