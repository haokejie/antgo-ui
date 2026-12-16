// Package locale provides immutable, versioned Ant Design locale data. Generated
// language functions and Load return snapshots; only selected packages enter HTML.
package locale

import (
	"encoding/json"
	"fmt"
	"math"
	"regexp"
	"slices"
	"strings"

	"github.com/haokejie/antgo-ui/internal/protocol"
)

var languageName = regexp.MustCompile(namePattern)

type Locale struct {
	name, data string
	values     map[string]any
}

var catalog = func() map[string]json.RawMessage {
	var result map[string]json.RawMessage
	if err := json.Unmarshal([]byte(catalogJSON), &result); err != nil {
		panic(err)
	}
	return result
}()
var kinds = func() map[string][]string {
	var result map[string][]string
	if err := json.Unmarshal([]byte(kindsJSON), &result); err != nil {
		panic(err)
	}
	return result
}()

func Supported() []string {
	names := make([]string, 0, len(catalog))
	for name := range catalog {
		names = append(names, name)
	}
	slices.Sort(names)
	return names
}
func Load(name string) (Locale, error) {
	data, ok := catalog[name]
	if !ok {
		return Locale{}, fmt.Errorf("locale: unsupported package %q", name)
	}
	var values map[string]any
	if err := json.Unmarshal(data, &values); err != nil {
		return Locale{}, err
	}
	return Locale{name: name, data: string(data), values: values}, nil
}

// New creates a custom data package using the same checked translation keys.
func New(name string, data map[string]any) (Locale, error) {
	if len(name) > maxNameLength || !languageName.MatchString(name) {
		return Locale{}, fmt.Errorf("locale: invalid language name %q", name)
	}
	encoded, err := json.Marshal(data)
	if err != nil {
		return Locale{}, err
	}
	var normalized map[string]any
	if err = json.Unmarshal(encoded, &normalized); err != nil {
		return Locale{}, err
	}
	if normalized == nil {
		return Locale{}, fmt.Errorf("locale: data must be an object")
	}
	if err = validate(normalized, ""); err != nil {
		return Locale{}, err
	}
	return Locale{name: name, data: string(encoded), values: normalized}, nil
}
func builtin(name string) Locale {
	value, err := Load(name)
	if err != nil {
		panic(err)
	}
	return value
}
func (l Locale) Name() string { return l.name }
func (l Locale) IsSet() bool  { return l.data != "" }
func (l Locale) Data() map[string]any {
	if !l.IsSet() {
		return nil
	}
	var result map[string]any
	if err := json.Unmarshal([]byte(l.data), &result); err != nil {
		panic(err)
	}
	return result
}

// With deep-merges a checked data override and returns a new snapshot. Null,
// unknown keys and values outside the pinned locale schema are rejected.
func (l Locale) With(overrides map[string]any) (Locale, error) {
	if !l.IsSet() {
		return Locale{}, fmt.Errorf("locale: cannot override an unset package")
	}
	data, err := json.Marshal(overrides)
	if err != nil {
		return Locale{}, err
	}
	var normalized map[string]any
	if err = json.Unmarshal(data, &normalized); err != nil {
		return Locale{}, err
	}
	if normalized == nil {
		return Locale{}, fmt.Errorf("locale: overrides must be an object")
	}
	if err = validate(normalized, ""); err != nil {
		return Locale{}, err
	}
	base := l.Data()
	merge(base, normalized)
	data, err = json.Marshal(base)
	if err != nil {
		return Locale{}, err
	}
	return Locale{name: l.name, data: string(data), values: base}, nil
}
func merge(base, next map[string]any) {
	for key, value := range next {
		left, lok := base[key].(map[string]any)
		right, rok := value.(map[string]any)
		if lok && rok {
			merge(left, right)
		} else {
			base[key] = value
		}
	}
}
func validate(value any, path string) error {
	kind := ""
	switch v := value.(type) {
	case map[string]any:
		kind = "object"
		for key, item := range v {
			if key == "" || strings.ContainsAny(key, ".*") {
				return fmt.Errorf("locale: invalid key %q", key)
			}
			next := key
			if path != "" {
				next = path + "." + key
			}
			if err := validate(item, next); err != nil {
				return err
			}
		}
	case []any:
		kind = "array"
		for _, item := range v {
			if err := validate(item, path+".*"); err != nil {
				return err
			}
		}
	case string:
		kind = "string"
	case bool:
		kind = "boolean"
	case float64:
		kind = "number"
		if math.IsNaN(v) || math.IsInf(v, 0) || math.Abs(v) > 9_007_199_254_740_991 {
			return fmt.Errorf("locale: unsafe number %s", path)
		}
	}
	if !slices.Contains(kinds[path], kind) {
		return fmt.Errorf("locale: invalid value or unknown path %s", path)
	}
	return nil
}

// Text uses the selected package, then the pinned English text for a missing
// path. A present value of the wrong type is an error, never a default string.
func (l Locale) Text(path ...string) (string, error) {
	if !l.IsSet() || len(path) == 0 {
		return "", fmt.Errorf("locale: text requires a package and path")
	}
	lookup := func(data map[string]any) (any, bool) {
		var value any = data
		for _, part := range path {
			object, ok := value.(map[string]any)
			if !ok {
				return nil, false
			}
			value, ok = object[part]
			if !ok {
				return nil, false
			}
		}
		return value, true
	}
	value, ok := lookup(l.values)
	if !ok {
		value, ok = lookup(EnUS().values)
	}
	if text, valid := value.(string); ok && valid {
		return text, nil
	}
	return "", fmt.Errorf("locale: missing or non-text path %v", path)
}
func (l Locale) MarshalJSON() ([]byte, error) {
	if !l.IsSet() {
		return nil, fmt.Errorf("locale: unset package")
	}
	return protocol.Marshal("LocaleSpec", protocol.LocaleSpec{Name: l.name, Data: raw(l.values)})
}
func raw(data map[string]any) map[string]json.RawMessage {
	result := map[string]json.RawMessage{}
	for name, value := range data {
		encoded, err := json.Marshal(value)
		if err != nil {
			panic(err)
		}
		result[name] = encoded
	}
	return result
}
func (l *Locale) UnmarshalJSON(data []byte) error {
	spec, err := protocol.Decode[protocol.LocaleSpec]("LocaleSpec", data)
	if err != nil {
		return err
	}
	if len(spec.Name) > maxNameLength || !languageName.MatchString(spec.Name) {
		return fmt.Errorf("locale: invalid language name %q", spec.Name)
	}
	encoded, err := json.Marshal(spec.Data)
	if err != nil {
		return err
	}
	var decoded map[string]any
	if err = json.Unmarshal(encoded, &decoded); err != nil {
		return err
	}
	if err = validate(decoded, ""); err != nil {
		return err
	}
	*l = Locale{name: spec.Name, data: string(encoded), values: decoded}
	return nil
}
