package state

import (
	"encoding/json"
	"fmt"
	"math"
	"reflect"
)

// NamePath preserves string keys (including literal dots) and numeric indexes.
type NamePath struct {
	parts []any
	err   error
}

func Path(parts ...any) NamePath {
	result := NamePath{parts: make([]any, len(parts))}
	if len(parts) == 0 || len(parts) > 64 {
		result.err = fmt.Errorf("state: path requires 1..64 segments")
		return result
	}
	for i, part := range parts {
		if text, ok := part.(string); ok {
			result.parts[i] = text
			continue
		}
		if part == nil {
			result.err = fmt.Errorf("state: null path segment")
			return result
		}
		value := reflect.ValueOf(part)
		var number float64
		switch value.Kind() {
		case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
			number = float64(value.Int())
		case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
			number = float64(value.Uint())
		default:
			result.err = fmt.Errorf("state: path segment requires string or integer")
			return result
		}
		if number < 0 || number > 9_007_199_254_740_991 || math.Trunc(number) != number {
			result.err = fmt.Errorf("state: invalid path index")
			return result
		}
		result.parts[i] = number
	}
	return result
}
func (p NamePath) IsSet() bool { return p.parts != nil || p.err != nil }
func (p NamePath) MarshalJSON() ([]byte, error) {
	if p.err != nil {
		return nil, p.err
	}
	if len(p.parts) == 0 {
		return nil, fmt.Errorf("state: empty name path")
	}
	return json.Marshal(p.parts)
}
func (p NamePath) Parts() ([]any, error) {
	if _, err := p.MarshalJSON(); err != nil {
		return nil, err
	}
	return append([]any{}, p.parts...), nil
}

func (NamePath) AntGoDataSchema() (json.RawMessage, error) {
	return json.RawMessage(`{"kind":"path"}`), nil
}
func (p *NamePath) UnmarshalJSON(raw []byte) error {
	var parts []any
	if err := json.Unmarshal(raw, &parts); err != nil {
		return err
	}
	converted := make([]any, len(parts))
	for i, part := range parts {
		switch value := part.(type) {
		case string:
			converted[i] = value
		case float64:
			if value < 0 || math.Trunc(value) != value || value > 9_007_199_254_740_991 {
				return fmt.Errorf("state: invalid path index")
			}
			converted[i] = int64(value)
		default:
			return fmt.Errorf("state: invalid path part")
		}
	}
	next := Path(converted...)
	if next.err != nil {
		return next.err
	}
	*p = next
	return nil
}
