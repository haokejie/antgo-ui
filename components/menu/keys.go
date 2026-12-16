package menu

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"slices"
)

func someKeys(values []string) option.Value[[]string] { return option.Some(slices.Clone(values)) }

type keySource struct {
	Value, Default []string
	Controlled     bool
	Binding        *protocol.ValueBinding
	Codec          *protocol.Codec
}

func resolveKeys(ctx context.Context, value, defaults option.Value[[]string], bind state.Binding[[]string]) (keySource, error) {
	result := keySource{Value: []string{}, Default: []string{}, Controlled: value.IsSet()}
	if values, ok := value.Get(); ok {
		result.Value = append(result.Value, values...)
	}
	if values, ok := defaults.Get(); ok {
		result.Default = append(result.Default, values...)
	}
	if !bind.IsSet() {
		return result, nil
	}
	if value.IsSet() || defaults.IsSet() {
		return result, fmt.Errorf("menu: keys binding is exclusive with controlled and default keys")
	}
	raw, _, err := bind.Source(ctx)
	if err != nil {
		return result, err
	}
	binding, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	if err != nil {
		return result, err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return result, err
	}
	model, err := scope.Model(binding.Model)
	if err != nil {
		return result, err
	}
	data, err := codec.Data(model.Codec, model.Initial)
	if err != nil {
		return result, err
	}
	path := make([]any, len(binding.Path))
	for i, part := range binding.Path {
		if err = json.Unmarshal(part, &path[i]); err != nil {
			return result, err
		}
	}
	shape, initial, present, err := codec.At(model.Codec, data, path)
	if err != nil {
		return result, err
	}
	if shape.Kind != "array" || shape.Items == nil || shape.Items.Kind != "string" {
		return result, fmt.Errorf("menu: keys binding requires string[]")
	}
	result.Binding = &binding
	result.Codec = &shape
	result.Controlled = present
	if present && initial != nil {
		values, ok := initial.([]any)
		if !ok {
			return result, fmt.Errorf("menu: invalid keys source")
		}
		for _, raw := range values {
			key, ok := raw.(string)
			if !ok {
				return result, fmt.Errorf("menu: keys source requires string[]")
			}
			result.Value = append(result.Value, key)
		}
	}
	return result, nil
}
