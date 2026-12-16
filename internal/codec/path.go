package codec

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"math"
	"strconv"
)

// Partial keeps types but allows omitted object properties, as in a Form store.
func Partial(c protocol.Codec) protocol.Codec {
	if c.Kind == "date" {
		return c
	}
	c.Required = nil
	if c.Properties != nil {
		properties := map[string]protocol.Codec{}
		for name, value := range c.Properties {
			properties[name] = Partial(value)
		}
		c.Properties = properties
	}
	if c.Items != nil {
		value := Partial(*c.Items)
		c.Items = &value
	}
	if c.Additional != nil {
		value := Partial(*c.Additional)
		c.Additional = &value
	}
	return c
}
func At(c protocol.Codec, value any, parts []any) (protocol.Codec, any, bool, error) {
	present := true
	for _, part := range parts {
		switch key := part.(type) {
		case string:
			if c.Kind != "object" {
				return c, nil, false, fmt.Errorf("state: string path requires object")
			}
			next, ok := c.Properties[key]
			if !ok && c.Additional != nil {
				next = *c.Additional
				ok = true
			}
			if !ok {
				return c, nil, false, fmt.Errorf("state: unknown object key %q", key)
			}
			c = next
			object, ok := value.(map[string]any)
			if !ok {
				value = nil
				present = false
			} else {
				value, ok = object[key]
				present = present && ok
			}
		case float64:
			if c.Kind != "array" || c.Items == nil || key < 0 || math.Trunc(key) != key || key > 9_007_199_254_740_991 {
				return c, nil, false, fmt.Errorf("state: numeric path requires array index")
			}
			if c.Length != nil && key >= float64(*c.Length) {
				return c, nil, false, fmt.Errorf("state: index exceeds fixed array length")
			}
			sparse := IsSparse(c)
			if sparse && key >= math.MaxUint32 {
				return c, nil, false, fmt.Errorf("state: sparse index exceeds JavaScript array length")
			}
			c = *c.Items
			if sparse {
				object, ok := value.(map[string]any)
				var entries map[string]any
				if ok {
					entries, _ = object["entries"].(map[string]any)
				}
				value, ok = entries[strconv.FormatFloat(key, 'f', -1, 64)]
				present = present && ok
				continue
			}
			array, ok := value.([]any)
			if !ok || key >= float64(len(array)) {
				value = nil
				present = false
			} else {
				value = array[int(key)]
			}
		default:
			return c, nil, false, fmt.Errorf("state: invalid path segment")
		}
	}
	return c, value, present, nil
}
func Data(c protocol.Codec, raw []byte) (any, error) {
	if err := Validate(c, raw); err != nil {
		return nil, err
	}
	var value any
	err := json.Unmarshal(raw, &value)
	return value, err
}

// BindingCompatible compares the complete value shape. Optional properties and
// nullable leaves may be displayed as zero without changing the source store.
func BindingCompatible(actual, expected protocol.Codec) bool {
	if actual.Kind != expected.Kind || !sameFormat(actual.Format, expected.Format) || len(actual.Properties) != len(expected.Properties) {
		return false
	}
	if (actual.Length == nil) != (expected.Length == nil) || actual.Length != nil && *actual.Length != *expected.Length {
		return false
	}
	for name, a := range actual.Properties {
		b, ok := expected.Properties[name]
		if !ok || !BindingCompatible(a, b) {
			return false
		}
	}
	for _, pair := range [][2]*protocol.Codec{{actual.Items, expected.Items}, {actual.Additional, expected.Additional}} {
		if (pair[0] == nil) != (pair[1] == nil) {
			return false
		}
		if pair[0] != nil && !BindingCompatible(*pair[0], *pair[1]) {
			return false
		}
	}
	return true
}
func sameFormat(a, b *string) bool {
	if a == nil || b == nil {
		return a == nil && b == nil
	}
	return *a == *b
}
