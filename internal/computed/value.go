// Package computed validates the lossless value used by synchronous callbacks.
package computed

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"math"
	"regexp"
	"strconv"
)

var numberText = regexp.MustCompile(`^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$`)

func Number(text string) (float64, error) {
	switch text {
	case "NaN":
		return math.NaN(), nil
	case "Infinity":
		return math.Inf(1), nil
	case "-Infinity":
		return math.Inf(-1), nil
	}
	if !numberText.MatchString(text) {
		return 0, fmt.Errorf("value: invalid number text")
	}
	value, err := strconv.ParseFloat(text, 64)
	if err != nil || math.IsNaN(value) || math.IsInf(value, 0) {
		return 0, fmt.Errorf("value: invalid finite number")
	}
	return value, nil
}
func Decode(raw []byte) (protocol.ComputedValue, error) {
	value, err := protocol.Decode[protocol.ComputedValue]("ComputedValue", raw)
	if err != nil {
		return value, err
	}
	return value, Validate(value, 0)
}
func Validate(value protocol.ComputedValue, depth int) error {
	if depth > 16 {
		return fmt.Errorf("value: nesting limit")
	}
	fail := func() error { return fmt.Errorf("value: invalid %s representation", value.Kind) }
	scalar := value.Scalar != nil
	switch value.Kind {
	case "undefined", "null":
		if scalar || value.Number != nil || value.Array != nil || value.Object != nil {
			return fail()
		}
	case "boolean", "string":
		if !scalar || value.Number != nil || value.Array != nil || value.Object != nil {
			return fail()
		}
		if value.Kind == "string" {
			var text string
			if json.Unmarshal(value.Scalar, &text) != nil || bytes.Equal(bytes.TrimSpace(value.Scalar), []byte("null")) {
				return fail()
			}
		} else {
			var flag bool
			if json.Unmarshal(value.Scalar, &flag) != nil || bytes.Equal(bytes.TrimSpace(value.Scalar), []byte("null")) {
				return fail()
			}
		}
	case "number":
		if scalar || value.Number == nil || value.Array != nil || value.Object != nil {
			return fail()
		}
		if _, err := Number(*value.Number); err != nil {
			return err
		}
	case "array":
		if scalar || value.Number != nil || value.Array == nil || value.Object != nil || value.Array.Items == nil || value.Array.Length < 0 || uint64(value.Array.Length) > math.MaxUint32 {
			return fail()
		}
		for key, item := range value.Array.Items {
			index, err := strconv.ParseUint(key, 10, 32)
			if err != nil || strconv.FormatUint(index, 10) != key || index >= uint64(value.Array.Length) {
				return fail()
			}
			if err = Validate(item, depth+1); err != nil {
				return err
			}
		}
	case "object":
		if scalar || value.Number != nil || value.Array != nil || value.Object == nil || value.Object.Fields == nil {
			return fail()
		}
		for _, item := range value.Object.Fields {
			if err := Validate(item, depth+1); err != nil {
				return err
			}
		}
	default:
		return fail()
	}
	return nil
}

// Plain returns ordinary JSON data only when it can represent the value exactly.
func Plain(value protocol.ComputedValue) (json.RawMessage, error) {
	if err := Validate(value, 0); err != nil {
		return nil, err
	}
	return plain(value)
}
func plain(value protocol.ComputedValue) (json.RawMessage, error) {
	switch value.Kind {
	case "undefined":
		return nil, fmt.Errorf("value: undefined requires presence-aware lookup")
	case "null":
		return json.RawMessage("null"), nil
	case "string", "boolean":
		return append(json.RawMessage{}, value.Scalar...), nil
	case "number":
		n, err := Number(*value.Number)
		if err != nil {
			return nil, err
		}
		if math.IsNaN(n) || math.IsInf(n, 0) {
			return nil, fmt.Errorf("value: non-finite number requires Float64")
		}
		return json.RawMessage(*value.Number), nil
	case "array":
		if len(value.Array.Items) != value.Array.Length {
			return nil, fmt.Errorf("value: array holes require presence-aware lookup")
		}
		items := make([]json.RawMessage, value.Array.Length)
		for i := range items {
			var err error
			items[i], err = plain(value.Array.Items[strconv.Itoa(i)])
			if err != nil {
				return nil, err
			}
		}
		return json.Marshal(items)
	case "object":
		fields := map[string]json.RawMessage{}
		for key, item := range value.Object.Fields {
			raw, err := plain(item)
			if err != nil {
				return nil, err
			}
			fields[key] = raw
		}
		return json.Marshal(fields)
	}
	return nil, fmt.Errorf("value: invalid kind")
}
