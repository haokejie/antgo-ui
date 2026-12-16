// Package codec describes application Go data without Node or user-side code generation.
package codec

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"reflect"
	"slices"
	"sort"
	"strings"

	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/datevalue"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/schema/exact"
)

type Describer interface {
	AntGoDataSchema() (json.RawMessage, error)
}

// SparseDescriber keeps element traversal inside the current recursion guard.
type SparseDescriber interface{ AntGoSparseElement() reflect.Type }

func For[T any]() (protocol.Codec, error) {
	return describe(reflect.TypeFor[T](), map[reflect.Type]bool{}, 0)
}
func describe(t reflect.Type, visiting map[reflect.Type]bool, depth int) (protocol.Codec, error) {
	fail := func() (protocol.Codec, error) {
		return protocol.Codec{}, fmt.Errorf("antgo: unsupported data type %s; an explicit codec is required", t)
	}
	if depth > 32 || visiting[t] || t.Kind() == reflect.Interface {
		return fail()
	}
	visiting[t] = true
	defer delete(visiting, t)
	if t.Kind() == reflect.Pointer {
		c, err := describe(t.Elem(), visiting, depth+1)
		yes := true
		c.Nullable = &yes
		return c, err
	}
	if t.Implements(reflect.TypeFor[SparseDescriber]()) {
		element := reflect.New(t).Elem().Interface().(SparseDescriber).AntGoSparseElement()
		if element == nil {
			return fail()
		}
		item, err := describe(element, visiting, depth+1)
		format := "sparse"
		return protocol.Codec{Kind: "array", Format: &format, Items: &item}, err
	}
	if t.Implements(reflect.TypeFor[Describer]()) {
		descriptor := reflect.New(t).Elem().Interface().(Describer)
		raw, err := descriptor.AntGoDataSchema()
		if err != nil {
			return protocol.Codec{}, err
		}
		return protocol.Decode[protocol.Codec]("Codec", raw)
	}
	if t.Implements(reflect.TypeFor[json.Marshaler]()) || reflect.PointerTo(t).Implements(reflect.TypeFor[json.Marshaler]()) {
		return fail()
	}

	switch t.Kind() {
	case reflect.Bool:
		return protocol.Codec{Kind: "boolean"}, nil
	case reflect.String:
		return protocol.Codec{Kind: "string"}, nil
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64, reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		format := "integer"
		return protocol.Codec{Kind: "number", Format: &format}, nil
	case reflect.Float32, reflect.Float64:
		format := "float"
		return protocol.Codec{Kind: "number", Format: &format}, nil
	case reflect.Slice, reflect.Array:
		if t.Elem().Kind() == reflect.Uint8 {
			return fail()
		}
		item, err := describe(t.Elem(), visiting, depth+1)
		if err != nil {
			return protocol.Codec{}, err
		}
		c := protocol.Codec{Kind: "array", Items: &item}
		if t.Kind() == reflect.Array {
			length := t.Len()
			c.Length = &length
		} else {
			yes := true
			c.Nullable = &yes
		}
		return c, nil
	case reflect.Map:
		if t.Key().Kind() != reflect.String {
			return fail()
		}
		item, err := describe(t.Elem(), visiting, depth+1)
		if err != nil {
			return protocol.Codec{}, err
		}
		yes := true
		return protocol.Codec{Kind: "object", Additional: &item, Nullable: &yes}, nil
	case reflect.Struct:
		c := protocol.Codec{Kind: "object", Properties: make(map[string]protocol.Codec)}
		for i := range t.NumField() {
			field := t.Field(i)
			if !field.IsExported() {
				continue
			}
			if field.Anonymous {
				return fail()
			}
			tag := field.Tag.Get("json")
			parts := strings.Split(tag, ",")
			name := parts[0]
			if name == "-" {
				continue
			}
			if name == "" {
				name = field.Name
			}
			if slices.Contains(parts[1:], "string") {
				return fail()
			}
			if _, exists := c.Properties[name]; exists {
				return protocol.Codec{}, fmt.Errorf("antgo: duplicate JSON field %s", name)
			}
			property, err := describe(field.Type, visiting, depth+1)
			if err != nil {
				return protocol.Codec{}, err
			}
			c.Properties[name] = property
			if !slices.Contains(parts[1:], "omitempty") && !slices.Contains(parts[1:], "omitzero") {
				c.Required = append(c.Required, name)
			}
		}
		sort.Strings(c.Required)
		return c, nil
	default:
		return fail()
	}
}
func Encode[T any](value T) (protocol.Codec, json.RawMessage, error) {
	c, err := For[T]()
	if err != nil {
		return c, nil, err
	}
	data, err := json.Marshal(value)
	if err != nil {
		return c, nil, err
	}
	if err = Validate(c, data); err != nil {
		return c, nil, err
	}
	return c, data, nil
}
func Validate(c protocol.Codec, data []byte) error {
	var value any
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.UseNumber()
	if err := decoder.Decode(&value); err != nil {
		return err
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		return fmt.Errorf("antgo: trailing or malformed data JSON")
	}
	if err := validate(c, value, "data", 0); err != nil {
		return err
	}
	// Validate the original bytes too. The model allows 64 nested levels
	// and a date atom can contain up to 16 further levels.
	if hasAtom(c) {
		return protocol.CheckUniqueJSON(data, 64+16)
	}
	return nil
}
func validate(c protocol.Codec, value any, at string, depth int) error {
	if depth > 64 {
		return fmt.Errorf("antgo: data nesting limit at %s", at)
	}
	if IsSparse(c) && (c.Kind != "array" || c.Items == nil) {
		return fmt.Errorf("antgo: sparse format requires an array item codec at %s", at)
	}
	if c.Length != nil && (c.Kind != "array" || IsSparse(c) || c.Items == nil || *c.Length < 0 || int64(*c.Length) > 9007199254740991) {
		return fmt.Errorf("antgo: fixed length requires a dense array item codec and a nonnegative safe integer at %s", at)
	}
	if atomic(c) && (c.Format != nil || c.Items != nil || c.Additional != nil || len(c.Properties) != 0 || len(c.Required) != 0) {
		return fmt.Errorf("antgo: %s codec must remain an atomic leaf at %s", c.Kind, at)
	}
	if value == nil && (c.Kind == "null" || c.Nullable != nil && *c.Nullable) {
		return nil
	}
	fail := func() error { return fmt.Errorf("antgo: expected %s at %s", c.Kind, at) }
	switch c.Kind {
	case "bigint", "decimal":
		object, ok := value.(map[string]any)
		text, isText := object["text"].(string)
		if !ok || len(object) != 2 || object["kind"] != c.Kind || !isText || !exact.Valid(c.Kind, text) {
			return fail()
		}
	case "date":
		raw, err := json.Marshal(value)
		if err != nil {
			return err
		}
		_, err = datevalue.Decode(raw)
		return err
	case "value":
		raw, err := json.Marshal(value)
		if err != nil {
			return err
		}
		_, err = computed.Decode(raw)
		return err
	case "boolean":
		if _, ok := value.(bool); !ok {
			return fail()
		}
	case "string":
		if _, ok := value.(string); !ok {
			return fail()
		}
	case "number":
		n, ok := value.(json.Number)
		if !ok {
			return fail()
		}
		v, err := n.Float64()
		if err != nil || math.IsInf(v, 0) || math.IsNaN(v) {
			return fail()
		}
		if c.Format != nil && *c.Format == "integer" && (math.Trunc(v) != v || math.Abs(v) > 9007199254740991) {
			return fmt.Errorf("antgo: integer at %s needs a lossless codec", at)
		}
	case "path":
		parts, ok := value.([]any)
		if !ok || len(parts) == 0 || len(parts) > 64 {
			return fail()
		}
		for _, part := range parts {
			switch item := part.(type) {
			case string:
			case json.Number:
				number, err := item.Float64()
				if err != nil || number < 0 || math.Trunc(number) != number || number > 9007199254740991 {
					return fail()
				}
			default:
				return fail()
			}
		}
		return nil
	case "array":
		if IsSparse(c) {
			return validateSparse(c, value, at, depth)
		}
		array, ok := value.([]any)
		if !ok || c.Items == nil {
			return fail()
		}
		if c.Length != nil && len(array) != *c.Length {
			return fmt.Errorf("antgo: expected array length %d at %s", *c.Length, at)
		}
		for i, item := range array {
			if err := validate(*c.Items, item, fmt.Sprintf("%s[%d]", at, i), depth+1); err != nil {
				return err
			}
		}
	case "object":
		object, ok := value.(map[string]any)
		if !ok {
			return fail()
		}
		for _, required := range c.Required {
			if _, ok := object[required]; !ok {
				return fmt.Errorf("antgo: missing data field %s.%s", at, required)
			}
		}
		for name, item := range object {
			property, ok := c.Properties[name]
			if !ok {
				if c.Additional == nil {
					return fmt.Errorf("antgo: unexpected data field %s.%s", at, name)
				}
				property = *c.Additional
			}
			if err := validate(property, item, at+"."+name, depth+1); err != nil {
				return err
			}
		}
	default:
		return fail()
	}
	return nil
}
