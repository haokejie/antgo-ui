package collapse

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/value"
	"math"
	"reflect"
	"strconv"
	"unicode/utf8"
)

func keyText(raw any) (string, error) {
	if key, ok := raw.(key.Value); ok {
		if !key.IsSet() {
			return "", fmt.Errorf("collapse: empty key declaration")
		}
		var fields []string
		if err := json.Unmarshal([]byte(key.Canonical()), &fields); err != nil {
			return "", err
		}
		if fields[0] == "string" {
			if !utf8.ValidString(fields[1]) {
				return "", fmt.Errorf("collapse: key must be valid UTF-8")
			}
			return fields[1], nil
		}
		number, err := strconv.ParseFloat(fields[1], 64)
		if err != nil {
			return "", err
		}
		return keyText(number)
	}
	if dynamic, ok := raw.(value.Value); ok {
		switch dynamic.Kind() {
		case "string":
			var text string
			if err := dynamic.Decode(&text); err != nil {
				return "", err
			}
			return keyText(text)
		case "number":
			number, err := dynamic.Float64()
			if err != nil {
				return "", err
			}
			return keyText(number)
		default:
			return "", fmt.Errorf("collapse: each key must be a string or number")
		}
	}
	if raw == nil {
		return "", fmt.Errorf("collapse: each key must be a string or number")
	}
	data := reflect.ValueOf(raw)
	if data.Kind() == reflect.String {
		if !utf8.ValidString(data.String()) {
			return "", fmt.Errorf("collapse: key must be valid UTF-8")
		}
		return data.String(), nil
	}
	var number float64
	switch data.Kind() {
	case reflect.Float32, reflect.Float64:
		number = data.Float()
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		number = float64(data.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		number = float64(data.Uint())
	default:
		return "", fmt.Errorf("collapse: each key must be a string or number")
	}
	if math.IsNaN(number) || math.IsInf(number, 0) || math.Abs(number) > 9007199254740991 {
		return "", fmt.Errorf("collapse: numeric key must be finite and safe")
	}
	return themeengine.NumberString(number), nil
}
func normalizeKeys(raw any) ([]string, bool, error) {
	keys := []string{}
	if state, ok := raw.(interface {
		IsSet() bool
		IsNull() bool
	}); ok {
		if !state.IsSet() {
			return keys, false, nil
		}
		if state.IsNull() {
			return keys, true, nil
		}
	}
	if raw == nil {
		return keys, false, nil
	}
	if dynamic, ok := raw.(value.Value); ok {
		if dynamic.IsUndefined() {
			return keys, false, nil
		}
		if dynamic.IsNull() {
			return keys, true, nil
		}
		if dynamic.Kind() == "array" {
			length, _ := dynamic.Len()
			for index := 0; index < length; index++ {
				item, exists, err := dynamic.Lookup(index)
				if err != nil {
					return nil, false, err
				}
				if !exists {
					return nil, false, fmt.Errorf("collapse: key arrays cannot contain holes")
				}
				key, err := keyText(item)
				if err != nil {
					return nil, false, err
				}
				keys = append(keys, key)
			}
			return keys, true, nil
		}
	}
	data := reflect.ValueOf(raw)
	if data.Kind() == reflect.Slice || data.Kind() == reflect.Array {
		for i := 0; i < data.Len(); i++ {
			key, err := keyText(data.Index(i).Interface())
			if err != nil {
				return nil, false, err
			}
			keys = append(keys, key)
		}
		return keys, true, nil
	}
	key, err := keyText(raw)
	if err != nil {
		return nil, false, err
	}
	return []string{key}, true, nil
}
func active(keys []string, key string, accordion bool) bool {
	if accordion {
		return len(keys) > 0 && keys[0] == key
	}
	for _, candidate := range keys {
		if candidate == key {
			return true
		}
	}
	return false
}
