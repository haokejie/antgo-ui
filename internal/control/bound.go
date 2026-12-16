package control

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"strconv"
)

// BoundValue retains the validated storage bytes and absent-path semantics.
func BoundValue(scope *render.Scope, binding *protocol.ValueBinding, expected protocol.Codec, component string) (protocol.Codec, json.RawMessage, error) {
	model, err := scope.Model(binding.Model)
	if err != nil {
		return expected, nil, err
	}
	root, err := codec.Data(model.Codec, model.Initial)
	if err != nil {
		return expected, nil, err
	}
	parts := make([]any, len(binding.Path))
	for i, part := range binding.Path {
		if err = json.Unmarshal(part, &parts[i]); err != nil {
			return expected, nil, err
		}
	}
	actual, _, present, err := codec.At(model.Codec, root, parts)
	if err != nil {
		return expected, nil, err
	}
	if !codec.BindingCompatible(actual, expected) {
		return expected, nil, fmt.Errorf("%s: binding codec mismatch %s / %s", component, actual.Kind, expected.Kind)
	}
	if !present {
		return actual, nil, nil
	}
	// Walk only already-validated storage. Re-marshaling decoded any would
	// replace a stored JSON string's lone UTF-16 surrogate with U+FFFD.
	raw, current := model.Initial, model.Codec
	for _, part := range parts {
		switch key := part.(type) {
		case string:
			var object map[string]json.RawMessage
			if err = json.Unmarshal(raw, &object); err != nil {
				return actual, nil, err
			}
			raw = object[key]
			if child, ok := current.Properties[key]; ok {
				current = child
			} else if current.Additional != nil {
				current = *current.Additional
			}
		case float64:
			if codec.IsSparse(current) {
				var sparse struct {
					Entries map[string]json.RawMessage `json:"entries"`
				}
				if err = json.Unmarshal(raw, &sparse); err != nil {
					return actual, nil, err
				}
				raw = sparse.Entries[strconv.FormatFloat(key, 'f', -1, 64)]
			} else {
				var array []json.RawMessage
				if err = json.Unmarshal(raw, &array); err != nil {
					return actual, nil, err
				}
				if key < 0 || key >= float64(len(array)) {
					return actual, nil, fmt.Errorf("%s: stored binding path changed", component)
				}
				raw = array[int(key)]
			}
			if current.Items != nil {
				current = *current.Items
			}
		default:
			return actual, nil, fmt.Errorf("%s: invalid stored binding path", component)
		}
	}
	if raw == nil {
		return actual, nil, fmt.Errorf("%s: stored binding presence changed", component)
	}
	return actual, append(json.RawMessage{}, raw...), nil
}
