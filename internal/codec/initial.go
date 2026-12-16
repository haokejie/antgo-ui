package codec

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"math"
	"strconv"
)

// Initialize fills an absent path without overwriting null or other present values.
// Input bytes and the immutable model definition are never modified.
func Initialize(c protocol.Codec, raw json.RawMessage, path []any, initial json.RawMessage) (json.RawMessage, error) {
	return assign(c, raw, path, initial, false)
}

// Assign writes a validated value at a typed model path.
func Assign(c protocol.Codec, raw json.RawMessage, path []any, value json.RawMessage) (json.RawMessage, error) {
	return assign(c, raw, path, value, true)
}

func assign(c protocol.Codec, raw json.RawMessage, path []any, initial json.RawMessage, overwrite bool) (json.RawMessage, error) {
	root, err := Data(c, raw)
	if err != nil {
		return nil, err
	}
	leaf, _, present, err := At(c, root, path)
	if err != nil {
		return nil, err
	}
	if err = Validate(leaf, initial); err != nil {
		return nil, err
	}
	if present && !overwrite {
		return append(json.RawMessage{}, raw...), nil
	}
	var value any
	if err = json.Unmarshal(initial, &value); err != nil {
		return nil, err
	}
	root, err = putInitial(c, root, path, value)
	if err != nil {
		return nil, err
	}
	next, err := json.Marshal(root)
	if err == nil {
		err = Validate(c, next)
	}
	return next, err
}
func putInitial(c protocol.Codec, current any, path []any, value any) (any, error) {
	if len(path) == 0 {
		return value, nil
	}
	switch part := path[0].(type) {
	case string:
		next, ok := c.Properties[part]
		if !ok && c.Additional != nil {
			next = *c.Additional
			ok = true
		}
		if c.Kind != "object" || !ok {
			return nil, fmt.Errorf("state: invalid initial object path")
		}
		object, ok := current.(map[string]any)
		if !ok {
			if current != nil {
				return nil, fmt.Errorf("state: non-object initial container")
			}
			object = map[string]any{}
		}
		child, err := putInitial(next, object[part], path[1:], value)
		if err != nil {
			return nil, err
		}
		object[part] = child
		return object, nil
	case float64:
		if c.Kind != "array" || c.Items == nil || part < 0 || math.Trunc(part) != part || part > 9_007_199_254_740_991 {
			return nil, fmt.Errorf("state: invalid initial array path")
		}
		if IsSparse(c) {
			if part >= math.MaxUint32 {
				return nil, fmt.Errorf("state: initial sparse index exceeds array length")
			}
			object, ok := current.(map[string]any)
			if !ok {
				if current != nil {
					return nil, fmt.Errorf("state: invalid initial sparse container")
				}
				object = map[string]any{"length": float64(0), "entries": map[string]any{}}
			}
			entries, ok := object["entries"].(map[string]any)
			if !ok {
				return nil, fmt.Errorf("state: invalid initial sparse entries")
			}
			key := strconv.FormatFloat(part, 'f', -1, 64)
			child, err := putInitial(*c.Items, entries[key], path[1:], value)
			if err != nil {
				return nil, err
			}
			entries[key] = child
			length, ok := object["length"].(float64)
			if !ok {
				return nil, fmt.Errorf("state: invalid initial sparse length")
			}
			if part >= length {
				object["length"] = part + 1
			}
			return object, nil
		}
		array, ok := current.([]any)
		if !ok {
			if current != nil {
				return nil, fmt.Errorf("state: invalid initial array container")
			}
			array = []any{}
		}
		if part > float64(len(array)) {
			return nil, fmt.Errorf("state: sparse initial assignment requires a missing-value codec")
		}
		if int(part) == len(array) {
			array = append(array, nil)
		}
		child, err := putInitial(*c.Items, array[int(part)], path[1:], value)
		if err != nil {
			return nil, err
		}
		array[int(part)] = child
		return array, nil
	default:
		return nil, fmt.Errorf("state: invalid initial path segment")
	}
}
