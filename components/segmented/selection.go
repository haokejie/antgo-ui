package segmented

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"math"
)

type selection struct {
	value, defaultValue     protocol.ComputedValue
	valueCodec, changeCodec protocol.Codec
	controlled              bool
	binding                 *protocol.ValueBinding
}

func storedAt(raw json.RawMessage, parts []any) (json.RawMessage, bool, error) {
	for _, part := range parts {
		switch key := part.(type) {
		case string:
			var object map[string]json.RawMessage
			if err := json.Unmarshal(raw, &object); err != nil {
				return nil, false, err
			}
			var ok bool
			raw, ok = object[key]
			if !ok {
				return nil, false, nil
			}
		case float64:
			if math.Trunc(key) != key || key < 0 {
				return nil, false, fmt.Errorf("segmented: invalid binding index")
			}
			var array []json.RawMessage
			if err := json.Unmarshal(raw, &array); err != nil {
				return nil, false, err
			}
			if key >= float64(len(array)) {
				return nil, false, nil
			}
			raw = array[int(key)]
		default:
			return nil, false, fmt.Errorf("segmented: invalid binding path")
		}
	}
	return raw, true, nil
}

func boundValue(ctx context.Context, binding *protocol.ValueBinding, expected protocol.Codec) (protocol.Codec, protocol.ComputedValue, error) {
	scope, err := render.FromContext(ctx)
	if err != nil {
		return expected, protocol.ComputedValue{}, err
	}
	pathJSON, err := json.Marshal(binding.Path)
	if err != nil {
		return expected, protocol.ComputedValue{}, err
	}
	var parts []any
	if err = json.Unmarshal(pathJSON, &parts); err != nil {
		return expected, protocol.ComputedValue{}, err
	}
	for _, model := range scope.Models() {
		if model.Name != binding.Model {
			continue
		}
		var initial any
		if err = json.Unmarshal(model.Initial, &initial); err != nil {
			return expected, protocol.ComputedValue{}, err
		}
		actual, _, _, err := codec.At(model.Codec, initial, parts)
		if err != nil {
			return expected, protocol.ComputedValue{}, err
		}
		if !codec.BindingCompatible(actual, expected) {
			return expected, protocol.ComputedValue{}, fmt.Errorf("segmented: binding value codec mismatch")
		}
		raw, present, err := storedAt(model.Initial, parts)
		if err != nil {
			return expected, protocol.ComputedValue{}, err
		}
		if !present {
			return actual, protocol.ComputedValue{Kind: "undefined"}, nil
		}
		value, err := scalarStored(actual, raw)
		if err != nil {
			return actual, value, err
		}
		return actual, value, validateValue(value, false)
	}
	return expected, protocol.ComputedValue{}, fmt.Errorf("segmented: binding model is not declared")
}

func prepareSelection[T any](ctx context.Context, p Props[T], options []protocol.SegmentedOption) (selection, error) {
	var result selection
	c, err := codec.For[T]()
	if err != nil {
		return result, err
	}
	if (c.Kind != "string" && c.Kind != "number" && c.Kind != "value") || c.Nullable != nil && *c.Nullable {
		return result, fmt.Errorf("segmented: a non-nullable string, number, or value.Value consumer is required")
	}
	result.valueCodec, result.changeCodec = c, c
	result.value = protocol.ComputedValue{Kind: "undefined"}
	result.defaultValue = protocol.ComputedValue{Kind: "undefined"}
	if len(options) > 0 {
		result.defaultValue = options[0].Value
	}
	if p.Value.IsSet() && p.DefaultValue.IsSet() || p.Bind.IsSet() && (p.Value.IsSet() || p.DefaultValue.IsSet()) {
		return result, fmt.Errorf("segmented: Value, DefaultValue and Bind are mutually exclusive")
	}
	if control.FieldRoot(ctx) != nil && (p.Value.IsSet() || p.DefaultValue.IsSet() || p.Bind.IsSet()) {
		return result, fmt.Errorf("segmented: Form field owns Value")
	}
	v, d := p.Value, p.DefaultValue
	if v.IsNull() {
		v = option.Value[T]{}
	}
	if d.IsNull() {
		d = option.Value[T]{}
	}
	var zero T
	_, result.controlled, result.binding, err = control.Resolve(ctx, v, d, p.Bind, zero)
	if err != nil {
		return result, err
	}
	if result.binding != nil {
		result.valueCodec, result.value, err = boundValue(ctx, result.binding, c)
		if err != nil {
			return result, err
		}
	} else if p.Value.IsSet() {
		result.controlled = true
		if p.Value.IsNull() {
			result.value = protocol.ComputedValue{Kind: "null"}
		} else {
			value, _ := p.Value.Get()
			result.value, err = scalarValue(value)
			if err != nil {
				return result, err
			}
		}
	}
	if err = validateValue(result.value, false); err != nil {
		return result, err
	}
	if value, ok := p.DefaultValue.Get(); ok {
		def, err := scalarValue(value)
		if err != nil {
			return result, err
		}
		if err = validateValue(def, false); err != nil {
			return result, err
		}
		if def.Kind != "undefined" && def.Kind != "null" {
			result.defaultValue = def
		}
	}
	return result, nil
}
