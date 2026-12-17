package control

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/state"
	"slices"
)

// Appearance resolves an optional display binding against the same finite
// choices used by the component's client.
func Appearance[T ~string](ctx context.Context, component, field string, value T, binding state.Binding[string], choices ...string) (T, *protocol.ValueBinding, error) {
	if !binding.IsSet() {
		return value, nil, nil
	}
	if value != "" {
		return "", nil, fmt.Errorf("%s: %s and Bind%s are mutually exclusive", component, field, field)
	}
	raw, initial, err := binding.Source(ctx)
	if err != nil {
		return "", nil, err
	}
	source, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	if err != nil {
		return "", nil, err
	}
	if err = ValidateStringBinding(ctx, &source, component); err != nil {
		return "", nil, err
	}
	if !slices.Contains(choices, initial) {
		return "", nil, fmt.Errorf("%s: invalid bound %s %q", component, field, initial)
	}
	return T(initial), &source, nil
}
