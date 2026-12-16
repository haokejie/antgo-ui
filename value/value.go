// Package value exposes immutable callback values, including undefined and array holes.
package value

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"reflect"
	"strconv"
)

type Value struct{ wire *protocol.ComputedValue }

func (Value) AntGoDataSchema() (json.RawMessage, error) {
	return json.RawMessage(`{"kind":"value"}`), nil
}
func (v Value) node() protocol.ComputedValue {
	if v.wire == nil {
		return protocol.ComputedValue{Kind: "undefined"}
	}
	return *v.wire
}
func (v Value) Kind() string                 { return v.node().Kind }
func (v Value) IsUndefined() bool            { return v.Kind() == "undefined" }
func (v Value) IsNull() bool                 { return v.Kind() == "null" }
func (v Value) MarshalJSON() ([]byte, error) { return protocol.Marshal("ComputedValue", v.node()) }
func (v *Value) UnmarshalJSON(raw []byte) error {
	wire, err := computed.Decode(raw)
	if err != nil {
		return err
	}
	v.wire = &wire
	return nil
}
func (v Value) JSON() (json.RawMessage, error) { return computed.Plain(v.node()) }
func (v Value) Decode(target any) error {
	raw, err := v.JSON()
	if err != nil {
		return err
	}
	return json.Unmarshal(raw, target)
}
func (v Value) Float64() (float64, error) {
	node := v.node()
	if node.Kind != "number" {
		return 0, fmt.Errorf("value: expected number")
	}
	return computed.Number(*node.Number)
}
func (v Value) Len() (int, error) {
	node := v.node()
	if node.Array != nil {
		return node.Array.Length, nil
	}
	if node.Object != nil {
		return len(node.Object.Fields), nil
	}
	return 0, fmt.Errorf("value: expected array or object")
}

// Lookup distinguishes an absent entry from a present undefined or null entry.
func (v Value) Lookup(part any) (Value, bool, error) {
	node := v.node()
	var child protocol.ComputedValue
	var exists bool
	if name, ok := part.(string); ok {
		if node.Object == nil {
			return Value{}, false, fmt.Errorf("value: string lookup requires object")
		}
		child, exists = node.Object.Fields[name]
	} else {
		if node.Array == nil {
			return Value{}, false, fmt.Errorf("value: numeric lookup requires array")
		}
		if part == nil {
			return Value{}, false, fmt.Errorf("value: invalid array index")
		}
		number := reflect.ValueOf(part)
		var index uint64
		switch number.Kind() {
		case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
			if number.Int() < 0 {
				return Value{}, false, fmt.Errorf("value: invalid array index")
			}
			index = uint64(number.Int())
		case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
			index = number.Uint()
		default:
			return Value{}, false, fmt.Errorf("value: index must be an integer")
		}
		if index >= uint64(node.Array.Length) {
			return Value{}, false, nil
		}
		child, exists = node.Array.Items[strconv.FormatUint(index, 10)]
	}
	if !exists {
		return Value{}, false, nil
	}
	return Value{wire: &child}, true, nil
}
