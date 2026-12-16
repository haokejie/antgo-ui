// Package semanticstyles owns serialization of nonce-backed component styles.
package semanticstyles

import (
	"crypto/sha256"
	"fmt"
	"maps"
	"regexp"
	"slices"
	"sort"
	"strings"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/themecss"
	"github.com/haokejie/antgo-ui/semantic"
)

var property = regexp.MustCompile(`^(?:-?[a-z][a-z0-9-]*|--[A-Za-z0-9_-]+)$`)

func ID(owner string) string {
	return fmt.Sprintf("antgo-component-style-%x", sha256.Sum256([]byte(owner)))
}
func Quote(value string) string {
	var out strings.Builder
	for _, char := range value {
		switch {
		case char == '\\' || char == '"':
			out.WriteRune('\\')
			out.WriteRune(char)
		case char == '<':
			out.WriteString(`\3c `)
		case char == 0:
			out.WriteString(`\fffd `)
		case char < 32 || char == 127:
			fmt.Fprintf(&out, `\%x `, char)
		default:
			out.WriteRune(char)
		}
	}
	return out.String()
}

func MergeStyle(styles ...semantic.Style) semantic.Style {
	result := semantic.Style{}
	for _, style := range styles {
		for k, v := range style {
			result[k] = v
		}
	}
	return result
}
func Encode(value *semantic.Config) *protocol.SemanticDefaults {
	if value == nil {
		return nil
	}
	result := &protocol.SemanticDefaults{Class: value.Class, Style: MergeStyle(value.Style), ClassNames: MergeClasses(value.ClassNames), Styles: EncodeStyles(value.Styles)}
	if value.Resolve.IsSet() {
		result.Resolve = &protocol.SemanticResolverRef{Name: value.Resolve.Name, Component: value.Resolve.Component, Registry: value.Resolve.Registry}
	}
	return result
}
func Decode(value *protocol.SemanticDefaults) *semantic.Config {
	if value == nil {
		return nil
	}
	result := &semantic.Config{Class: value.Class, Style: MergeStyle(value.Style), ClassNames: MergeClasses(value.ClassNames), Styles: semantic.Styles{}}
	if value.Resolve != nil {
		result.Resolve = Reference(value.Resolve)
	}
	for _, part := range value.Styles {
		result.Styles[part.Part] = MergeStyle(part.Properties)
	}
	return result
}
func MergeClasses(values ...semantic.ClassNames) semantic.ClassNames {
	result := semantic.ClassNames{}
	for _, value := range values {
		for part, name := range value {
			result[part] = strings.Trim(result[part]+" "+name, " \t\n\r\f")
		}
	}
	return result
}
func EncodeStyles(styles semantic.Styles) []protocol.SemanticStyle {
	result := []protocol.SemanticStyle{}
	for _, part := range sorted(styles) {
		result = append(result, protocol.SemanticStyle{Part: part, Properties: MergeStyle(styles[part])})
	}
	return result
}
func sorted[T any](values map[string]T) []string {
	result := []string{}
	for k := range values {
		result = append(result, k)
	}
	sort.Strings(result)
	return result
}
func Validate(states []protocol.SemanticState, parts ...string) error {
	allowed := map[string]bool{}
	for _, part := range parts {
		allowed[part] = true
	}
	keys := map[string]bool{}
	for _, state := range states {
		if keys[state.Key] {
			return fmt.Errorf("semantic: duplicate state %q", state.Key)
		}
		keys[state.Key] = true
		for part := range state.ClassNames {
			if !allowed[part] {
				return fmt.Errorf("semantic: unknown part %q", part)
			}
		}
		seen := map[string]bool{}
		for _, style := range state.Styles {
			if !allowed[style.Part] || seen[style.Part] {
				return fmt.Errorf("semantic: invalid or duplicate part %q", style.Part)
			}
			seen[style.Part] = true
			if style.Order != nil {
				ordered := map[string]bool{}
				for _, name := range style.Order {
					if ordered[name] {
						return fmt.Errorf("semantic: duplicate ordered property")
					}
					if _, ok := style.Properties[name]; !ok {
						return fmt.Errorf("semantic: unknown ordered property")
					}
					ordered[name] = true
				}
				if len(ordered) != len(style.Properties) {
					return fmt.Errorf("semantic: incomplete declaration order")
				}
			}
			for name, value := range style.Properties {
				if !property.MatchString(name) {
					return fmt.Errorf("semantic: invalid CSS property %q", name)
				}
				if _, err := themecss.Value(value); err != nil {
					return err
				}
			}
			numbers := map[string]bool{}
			for _, name := range style.NumberProperties {
				if numbers[name] || style.Properties[name] == "" {
					return fmt.Errorf("semantic: invalid numeric style source")
				}
				numbers[name] = true
			}
		}
	}
	return nil
}
func CSS(owner string, states []protocol.SemanticState) (string, error) {
	return css(owner, states, false, false, 1, "semantic")
}

// DirectCSS limits semantic declarations to root's own direct parts. Containers
// with arbitrary nested content use this without a second style implementation.
func DirectCSS(owner string, states []protocol.SemanticState) (string, error) {
	return css(owner, states, true, false, 1, "semantic")
}

// DirectCSSPriority keeps inline-equivalent semantics above compound structure
// selectors while limiting them to the owner's immediate parts.
func DirectCSSPriority(owner string, states []protocol.SemanticState, weight int) (string, error) {
	if weight < 1 || weight > 16 {
		return "", fmt.Errorf("semantic: invalid owner weight")
	}
	return css(owner, states, true, false, weight, "semantic")
}

// OwnedCSS addresses nested named parts without leaking declarations into nested components.
func OwnedCSS(owner string, states []protocol.SemanticState) (string, error) {
	return css(owner, states, false, true, 1, "semantic")
}

// OwnedCSSPriority preserves semantic declaration priority above dense component selectors.
func OwnedCSSPriority(owner string, states []protocol.SemanticState, weight int) (string, error) {
	if weight < 1 || weight > 16 {
		return "", fmt.Errorf("semantic: invalid owner weight")
	}
	return css(owner, states, false, true, weight, "semantic")
}
func css(owner string, states []protocol.SemanticState, direct, owned bool, weight int, namespace string) (string, error) {
	var out strings.Builder
	for _, state := range states {
		root := strings.Repeat(`[data-antgo-`+namespace+`-owner="`+Quote(owner)+`"]`, weight) + `[data-antgo-` + namespace + `-state="` + Quote(state.Key) + `"]`
		for _, style := range state.Styles {
			if len(style.Properties) == 0 {
				continue
			}
			selector := root
			if namespace == "menu" {
				selector = menuSelector(root, owner, style.Part)
			} else if style.Part != "root" {
				if direct {
					selector += " >"
				}
				selector += ` [data-antgo-` + namespace + `-part="` + Quote(style.Part) + `"]`
				if owned {
					selector += `[data-antgo-` + namespace + `-part-owner="` + Quote(owner) + `"]`
				}
			}
			declarations := ""
			names := style.Order
			if names == nil {
				names = sorted(style.Properties)
			}
			for _, name := range names {
				if !property.MatchString(name) {
					return "", fmt.Errorf("semantic: invalid CSS property %q", name)
				}
				value, err := themecss.Value(style.Properties[name])
				if err != nil {
					return "", err
				}
				if value != "" {
					declarations += name + ":" + value + ";"
				}
			}
			if declarations != "" {
				out.WriteString(selector + "{" + declarations + "}")
			}
		}
	}
	return out.String(), nil
}

func ValidateDefaults(value *protocol.SemanticDefaults, parts ...string) error {
	if value == nil {
		return nil
	}
	if value.Resolve != nil {
		if err := Reference(value.Resolve).Validate(); err != nil {
			return err
		}
	}
	// Ordinary root declarations are separate from semantic root declarations.
	if err := Validate([]protocol.SemanticState{{Key: "defaults", ClassNames: value.ClassNames, Styles: value.Styles}}, parts...); err != nil {
		return err
	}
	return Validate([]protocol.SemanticState{{Key: "ordinary", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{{Part: "root", Properties: value.Style}}}}, parts...)
}

func ValidateSlots(value semantic.Slots, parts ...string) error {
	return Validate([]protocol.SemanticState{{Key: "resolved", ClassNames: MergeClasses(value.ClassNames), Styles: EncodeStyles(value.Styles)}}, parts...)
}

func ValidateProperty(name string) error {
	if !property.MatchString(name) {
		return fmt.Errorf("semantic: invalid CSS property %q", name)
	}
	return nil
}

// OrderedStyle preserves the first declaration slot while applying layer
// priority. Maps use sorted keys within each declared layer.
func OrderedStyle(part string, layers ...semantic.Style) protocol.SemanticStyle {
	properties := map[string]string{}
	names := []string{}
	for _, layer := range layers {
		for _, key := range slices.Sorted(maps.Keys(layer)) {
			if _, ok := properties[key]; !ok {
				names = append(names, key)
			}
			properties[key] = layer[key]
		}
	}
	return protocol.SemanticStyle{Part: part, Properties: properties, Order: names}
}

// MergeOrderedStyles combines already ordered semantic layers without losing
// shorthand/longhand positions at an internal component-family boundary.
func MergeOrderedStyles(part string, layers ...protocol.SemanticStyle) protocol.SemanticStyle {
	result := protocol.SemanticStyle{Part: part, Properties: map[string]string{}, Order: []string{}}
	var numbers map[string]bool
	for _, layer := range layers {
		if len(layer.NumberProperties) > 0 && numbers == nil {
			numbers = map[string]bool{}
		}
		names := layer.Order
		if names == nil {
			names = slices.Sorted(maps.Keys(layer.Properties))
		}
		for _, name := range names {
			if _, ok := result.Properties[name]; !ok {
				result.Order = append(result.Order, name)
			}
			result.Properties[name] = layer.Properties[name]
			if numbers != nil {
				numbers[name] = slices.Contains(layer.NumberProperties, name)
			}
		}
	}
	for _, name := range result.Order {
		if numbers[name] {
			result.NumberProperties = append(result.NumberProperties, name)
		}
	}
	return result
}
