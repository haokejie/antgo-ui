// Package option distinguishes absent, null, and explicitly configured zero values.
package option

import (
	"bytes"
	"encoding/json"
	"fmt"
)

type Value[T any] struct {
	state string
	value T
}

func Some[T any](v T) Value[T]    { return Value[T]{state: "value", value: v} }
func Null[T any]() Value[T]       { return Value[T]{state: "null"} }
func (v Value[T]) IsSet() bool    { return v.state != "" }
func (v Value[T]) IsNull() bool   { return v.state == "null" }
func (v Value[T]) Get() (T, bool) { return v.value, v.state == "value" }
func (v Value[T]) Or(defaultValue T) T {
	if v.state == "value" {
		return v.value
	}
	return defaultValue
}
func (v Value[T]) MarshalJSON() ([]byte, error) {
	if v.state == "value" {
		encoded, err := json.Marshal(v.value)
		if err != nil {
			return nil, err
		}
		if bytes.Equal(encoded, []byte("null")) {
			return nil, fmt.Errorf("option: Some cannot encode null; use Null or an explicit empty list")
		}
		return json.Marshal(struct {
			State string `json:"state"`
			Value T      `json:"value"`
		}{v.state, v.value})
	}
	state := v.state
	if state == "" {
		state = "absent"
	}
	return json.Marshal(struct {
		State string `json:"state"`
	}{state})
}
func (v *Value[T]) UnmarshalJSON(data []byte) error {
	var raw struct {
		State string          `json:"state"`
		Value json.RawMessage `json:"value"`
	}
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&raw); err != nil {
		return err
	}
	var next Value[T]
	switch raw.State {
	case "absent", "null":
		if raw.Value != nil {
			return fmt.Errorf("option: %s cannot have a value", raw.State)
		}
		if raw.State == "null" {
			next.state = "null"
		}
	case "value":
		if raw.Value == nil || bytes.Equal(raw.Value, []byte("null")) {
			return fmt.Errorf("option: value requires non-null data; use Null")
		}
		next.state = "value"
		if err := json.Unmarshal(raw.Value, &next.value); err != nil {
			return err
		}
	default:
		return fmt.Errorf("option: invalid state %q", raw.State)
	}
	*v = next
	return nil
}
