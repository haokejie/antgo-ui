// Package theme resolves Ant Design seed, map and alias tokens without Node or
// browser access. Built-in rules are generated from the pinned upstream sources.
package theme

import (
	"encoding/json"
	"fmt"
	themetypes "github.com/haokejie/antgo-ui/internal/schema/theme"
	"github.com/haokejie/antgo-ui/option"
	"math"
	"reflect"
	"slices"

	"github.com/haokejie/antgo-ui/internal/themeengine"
)

// Algorithm names a built-in or registered Go derivative. Order, including repeats, matters.
type Algorithm string

const (
	DefaultAlgorithm Algorithm = "default"
	DarkAlgorithm    Algorithm = "dark"
	CompactAlgorithm Algorithm = "compact"
)

// Token contains scalar seed, map or alias tokens. Omitted keys inherit; explicit
// zero, false and empty strings are preserved. Null and unknown names are errors.
type Token map[string]any
type Config struct {
	Algorithm   []Algorithm
	Token       Token
	Components  map[string]Component
	Inherit     option.Value[bool]
	CSSVar      *CSSVar
	Hashed      option.Value[bool]
	ZeroRuntime option.Value[bool]
}

// Compute applies derivatives in order and then upstream alias/override rules.
// An omitted algorithm uses defaultAlgorithm. An explicit empty list is invalid.
func Compute(config Config) (Token, error) {
	if config.Components != nil || config.Inherit.IsSet() || config.CSSVar != nil || config.Hashed.IsSet() || config.ZeroRuntime.IsSet() {
		resolved, err := Resolve(config, nil)
		return resolved.Token, err
	}
	names, err := algorithmNames(config.Algorithm)
	if err != nil {
		return nil, err
	}
	normalized, err := normalize(config.Token)
	if err != nil {
		return nil, err
	}
	result, err := computeBuiltin(normalized, names)
	if err != nil {
		return nil, err
	}
	if _, err = normalize(result); err != nil {
		return nil, fmt.Errorf("theme: invalid derived result: %w", err)
	}
	if len(result) != len(tokenKinds) {
		return nil, fmt.Errorf("theme: incomplete derived result")
	}
	return result, nil
}

// Seed returns an independent copy of the fixed upstream seed defaults.
func Seed() Token { return themeengine.Seed() }

var tokenKinds = func() map[string]string {
	var kinds map[string]string
	if err := json.Unmarshal([]byte(tokenKindsJSON), &kinds); err != nil {
		panic(err)
	}
	return kinds
}()

func normalize(token Token) (Token, error) { return normalizeComponent(token, "") }
func normalizeComponent(token Token, component string) (Token, error) {
	result := make(Token, len(token))
	for name, value := range token {
		allowed := []string{}
		if kind, ok := tokenKinds[name]; ok {
			allowed = []string{kind}
			if declared := themetypes.Kinds(name); declared != nil {
				allowed = declared
			}
		}
		if component == "*" {
			for _, kinds := range componentKinds {
				allowed = append(allowed, kinds[name]...)
			}
		} else if component != "" {
			if types, ok := componentKinds[component][name]; ok {
				allowed = types
			}
		}
		if declared := themetypes.AliasKinds(component, name); len(declared) > 0 {
			allowed = declared
		}
		if len(allowed) == 0 {
			return nil, fmt.Errorf("theme: unknown token %s.%s", component, name)
		}
		if value == nil {
			return nil, fmt.Errorf("theme: token %s cannot be null", name)
		}
		raw := reflect.ValueOf(value)
		kind := ""
		var normalized any
		switch raw.Kind() {
		case reflect.String:
			kind = "string"
			normalized = raw.String()
		case reflect.Bool:
			kind = "boolean"
			normalized = raw.Bool()
		case reflect.Float32, reflect.Float64, reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64, reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
			n := 0.0
			switch raw.Kind() {
			case reflect.Float32, reflect.Float64:
				n = raw.Float()
			case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
				n = float64(raw.Int())
			default:
				n = float64(raw.Uint())
			}
			if math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9_007_199_254_740_991 {
				return nil, fmt.Errorf("theme: token %s requires finite, safe number", name)
			}
			kind = "number"
			normalized = n
		default:
			return nil, fmt.Errorf("theme: token %s requires %v", name, allowed)
		}
		if !slices.Contains(allowed, kind) {
			return nil, fmt.Errorf("theme: token %s requires %v", name, allowed)
		}
		result[name] = normalized
	}
	return result, nil
}
