package form

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

// Submission arrays use one object per logical slot: {} is absent and
// {"value": ...} is present. Keeping slots in the JSON array also bounds Go
// materialization by the received payload, unlike a sparse length header.
func submissionCodec[T any]() (protocol.Codec, error) {
	c, err := valuesCodec[T]()
	return projectionCodec(c), err
}
func projectionCodec(c protocol.Codec) protocol.Codec {
	if c.Properties != nil {
		properties := make(map[string]protocol.Codec, len(c.Properties))
		for name, property := range c.Properties {
			properties[name] = projectionCodec(property)
		}
		c.Properties = properties
	}
	if c.Additional != nil {
		child := projectionCodec(*c.Additional)
		c.Additional = &child
	}
	if c.Items != nil {
		child := projectionCodec(*c.Items)
		if !codec.IsSparse(c) {
			child = protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{"value": child}}
		}
		c.Items = &child
	}
	return c
}

// projectData converts between the submission representation and Go's JSON
// representation. Only the Go view maps absent slots to their zero value;
// the authoritative wire snapshot retains presence for Field and re-encoding.
func projectData(c protocol.Codec, value any, encode bool) any {
	if value == nil {
		return nil
	}
	if c.Kind == "array" && c.Items != nil {
		if codec.IsSparse(c) {
			object := value.(map[string]any)
			entries := make(map[string]any)
			for name, item := range object["entries"].(map[string]any) {
				entries[name] = projectData(*c.Items, item, encode)
			}
			return map[string]any{"length": object["length"], "entries": entries}
		}
		array := value.([]any)
		result := make([]any, len(array))
		for i, item := range array {
			if encode {
				result[i] = map[string]any{"value": projectData(*c.Items, item, true)}
			} else if entry, present := item.(map[string]any)["value"]; present {
				result[i] = projectData(*c.Items, entry, false)
			} else {
				result[i] = projectionZero(*c.Items)
			}
		}
		return result
	}
	if c.Kind == "object" {
		result := make(map[string]any)
		for name, item := range value.(map[string]any) {
			child, ok := c.Properties[name]
			if !ok {
				child = *c.Additional
			}
			result[name] = projectData(child, item, encode)
		}
		return result
	}
	return value
}

// Custom decoders such as Sparse validate their nested JSON before decoding.
// Materialize typed zero values there too, instead of inserting null into a
// non-nullable string/bool/object array. Presence remains in the wire snapshot.
func projectionZero(c protocol.Codec) any {
	if c.Nullable != nil && *c.Nullable {
		return nil
	}
	switch c.Kind {
	case "bigint", "decimal":
		return protocol.ExactNumber{Kind: c.Kind, Text: "0"}
	case "date":
		return map[string]any{"kind": "undefined"}
	case "boolean":
		return false
	case "number":
		return float64(0)
	case "string":
		return ""
	case "object":
		return map[string]any{}
	case "array":
		if codec.IsSparse(c) {
			return map[string]any{"length": float64(0), "entries": map[string]any{}}
		}
		if c.Length != nil && c.Items != nil {
			items := make([]any, *c.Length)
			for i := range items {
				items[i] = projectionZero(*c.Items)
			}
			return items
		}
		return []any{}
	default:
		return nil
	}
}
func encodeSubmission[T any](value T, snapshot json.RawMessage) (json.RawMessage, error) {
	if snapshot != nil {
		return append(json.RawMessage{}, snapshot...), nil
	}
	c, err := valuesCodec[T]()
	if err != nil {
		return nil, err
	}
	raw, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}
	data, err := codec.Data(c, raw)
	if err != nil {
		return nil, err
	}
	return json.Marshal(projectData(c, data, true))
}
func decodeSubmission[T any](raw json.RawMessage) (T, error) {
	var value T
	c, err := valuesCodec[T]()
	if err != nil {
		return value, err
	}
	data, err := codec.Data(projectionCodec(c), raw)
	if err != nil {
		return value, err
	}
	plain, err := json.Marshal(projectData(c, data, false))
	if err != nil {
		return value, err
	}
	err = json.Unmarshal(plain, &value)
	return value, err
}
func projectionField(c protocol.Codec, value any, parts []any) (any, bool, error) {
	allPresent := true
	for _, part := range parts {
		parent := c
		next, field, present, err := codec.At(c, value, []any{part})
		if err != nil {
			return nil, false, err
		}
		if parent.Kind == "array" && !codec.IsSparse(parent) && present {
			slot, ok := field.(map[string]any)
			if !ok {
				return nil, false, fmt.Errorf("form: invalid projected array slot")
			}
			field, present = slot["value"]
		}
		c, value = next, field
		allPresent = allPresent && present
		if !present {
			// Validate the remaining path even when the selected value is absent.
			value = nil
		}
	}
	return value, allPresent, nil
}
