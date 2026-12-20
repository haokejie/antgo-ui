package protocol

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"slices"
	"strings"
)

type field struct {
	Type     string   `json:"type"`
	Optional bool     `json:"optional"`
	Enum     []string `json:"enum"`
}

var definitions = func() map[string]map[string]field {
	var schema struct {
		Types map[string]map[string]field `json:"types"`
	}
	if err := json.Unmarshal([]byte(schemaJSON), &schema); err != nil {
		panic(err)
	}
	return schema.Types
}()

func Marshal(name string, value any) ([]byte, error) {
	data, err := json.Marshal(value)
	if err != nil {
		return nil, err
	}
	if err = Validate(name, data); err != nil {
		return nil, err
	}
	return data, nil
}
func Decode[T any](name string, data []byte) (T, error) {
	var value T
	if err := Validate(name, data); err != nil {
		return value, err
	}
	err := json.Unmarshal(data, &value)
	return value, err
}
func Validate(name string, data []byte) error {
	value, err := decodeJSON(data)
	if err != nil {
		return err
	}
	return validate(name, value, name, 0)
}

func decodeJSON(data []byte) (any, error) {
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.UseNumber()
	var value any
	if err := decoder.Decode(&value); err != nil {
		return nil, err
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		return nil, fmt.Errorf("antgo: trailing or malformed JSON")
	}
	return value, nil
}

func validate(kind string, value any, at string, depth int) error {
	if depth > 64 {
		return fmt.Errorf("antgo: protocol nesting limit at %s", at)
	}
	fail := func() error { return fmt.Errorf("antgo: expected %s at %s", kind, at) }
	if item, ok := strings.CutPrefix(kind, "[]"); ok {
		array, ok := value.([]any)
		if !ok {
			return fail()
		}
		for i, v := range array {
			if err := validate(item, v, fmt.Sprintf("%s[%d]", at, i), depth+1); err != nil {
				return err
			}
		}
		return nil
	}
	if item, ok := strings.CutPrefix(kind, "map:"); ok {
		object, ok := value.(map[string]any)
		if !ok {
			return fail()
		}
		for k, v := range object {
			if err := validate(item, v, at+"."+k, depth+1); err != nil {
				return err
			}
		}
		return nil
	}
	switch kind {
	case "string":
		if _, ok := value.(string); !ok {
			return fail()
		}
		return nil
	case "boolean":
		if _, ok := value.(bool); !ok {
			return fail()
		}
		return nil
	case "integer", "number":
		n, ok := value.(json.Number)
		if !ok {
			return fail()
		}
		f, err := n.Float64()
		if err != nil || math.IsNaN(f) || math.IsInf(f, 0) {
			return fail()
		}
		if kind == "integer" && (math.Trunc(f) != f || math.Abs(f) > 9007199254740991) {
			return fail()
		}
		return nil
	case "json":
		switch v := value.(type) {
		case nil, string, bool:
			return nil
		case json.Number:
			return validate("number", v, at, depth+1)
		case []any:
			for i, item := range v {
				if err := validate("json", item, fmt.Sprintf("%s[%d]", at, i), depth+1); err != nil {
					return err
				}
			}
			return nil
		case map[string]any:
			for key, item := range v {
				if err := validate("json", item, at+"."+key, depth+1); err != nil {
					return err
				}
			}
			return nil
		default:
			return fail()
		}
	}
	return validateObject(kind, value, at, depth, nil)
}

func validateObject(kind string, value any, at string, depth int, prepared *PreparedField) error {
	fields, exists := definitions[kind]
	if !exists {
		return fmt.Errorf("antgo: undefined schema %q", kind)
	}
	object, ok := value.(map[string]any)
	if !ok {
		return fmt.Errorf("antgo: expected %s at %s", kind, at)
	}
	for key := range object {
		if _, ok := fields[key]; !ok {
			return fmt.Errorf("antgo: unexpected field %s.%s", at, key)
		}
	}
	for name, definition := range fields {
		v, exists := object[name]
		if prepared != nil && prepared.name == name {
			if exists {
				return fmt.Errorf("antgo: duplicate prepared field %s.%s", at, name)
			}
			continue
		}
		if !exists {
			if definition.Optional {
				continue
			}
			return fmt.Errorf("antgo: missing field %s.%s", at, name)
		}
		if err := definition.check(v, at+"."+name, depth+1); err != nil {
			return err
		}
	}
	return nil
}

func (f field) check(value any, path string, depth int) error {
	if err := validate(f.Type, value, path, depth); err != nil {
		return err
	}
	if len(f.Enum) > 0 {
		if text, ok := value.(string); !ok || !slices.Contains(f.Enum, text) {
			return fmt.Errorf("antgo: invalid enum at %s", path)
		}
	}
	return nil
}
