// Package themecss serializes generated variable metadata without accepting CSS rules.
package themecss

import (
	"encoding/json"
	"fmt"
	"regexp"
	"sort"
	"strings"

	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/internal/themestyle"
)

type variable struct {
	Name, CSS   string
	Unitless    bool
	defaultName string
}
type component struct {
	Selectors []string
	Resource  string
	Variables []variable
	skip      map[string]bool
}

func ComponentResource(name string) string { return rules.Components[name].Resource }

type metadata struct {
	Global     []variable
	Components map[string]component
	names      []string
}

var rules = func() metadata {
	var result metadata
	if err := json.Unmarshal([]byte(metadataJSON), &result); err != nil {
		panic(err)
	}
	prepare := func(variables []variable) {
		for i, v := range variables {
			variables[i].defaultName = themestyle.Escape(themestyle.Variable("ant", "", strings.TrimPrefix(v.CSS, "--ant-")))
		}
	}
	prepare(result.Global)
	for name, def := range result.Components {
		prepare(def.Variables)
		def.skip = make(map[string]bool, len(def.Variables))
		for _, v := range def.Variables {
			def.skip[v.Name] = true
		}
		result.Components[name] = def
		result.names = append(result.names, name)
	}
	sort.Strings(result.names)
	return result
}()
var scopePattern = regexp.MustCompile(`^[A-Za-z0-9_-]+$`)

func ValidID(id string) bool   { return id != "" && scopePattern.MatchString(id) }
func StyleID(id string) string { return "antgo-theme-style-" + id }

// Value allows balanced CSS value tokens. It rejects declaration/rule breaks and
// escapes literal '<' so a value cannot terminate an SSR style element.
func Value(value string) (string, error) {
	var out strings.Builder
	var stack []rune
	var quote rune
	comment := false
	escaped := false
	chars := []rune(value)
	for i := 0; i < len(chars); i++ {
		char := chars[i]
		if char == 0 || char < 32 && char != '\n' && char != '\r' && char != '\t' && char != '\f' {
			return "", fmt.Errorf("theme: invalid CSS control character")
		}
		if escaped {
			if char == '<' {
				out.WriteString(`\3c `)
			} else {
				out.WriteRune('\\')
				out.WriteRune(char)
			}
			escaped = false
			continue
		}
		if comment {
			if char == '*' && i+1 < len(chars) && chars[i+1] == '/' {
				out.WriteString("*/")
				i++
				comment = false
			} else if char == '<' {
				out.WriteString(`\3c `)
			} else {
				out.WriteRune(char)
			}
			continue
		}
		if char == '\\' {
			escaped = true
			continue
		}
		if quote != 0 {
			if char == '\n' || char == '\r' || char == '\f' {
				return "", fmt.Errorf("theme: newline in CSS string")
			}
			if char == quote {
				quote = 0
			}
			if char == '<' {
				out.WriteString(`\3c `)
			} else {
				out.WriteRune(char)
			}
			continue
		}
		if char == '/' && i+1 < len(chars) && chars[i+1] == '*' {
			out.WriteString("/*")
			i++
			comment = true
			continue
		}
		switch char {
		case '\'', '"':
			quote = char
		case '(', '[', '{':
			stack = append(stack, char)
		case ')', ']', '}':
			if len(stack) == 0 {
				return "", fmt.Errorf("theme: CSS rule delimiter outside value")
			}
			opening := stack[len(stack)-1]
			if char == ')' && opening != '(' || char == ']' && opening != '[' || char == '}' && opening != '{' {
				return "", fmt.Errorf("theme: mismatched CSS value delimiter")
			}
			stack = stack[:len(stack)-1]
		case ';':
			if len(stack) == 0 {
				return "", fmt.Errorf("theme: CSS declaration separator in value")
			}
		}
		if char == '<' {
			out.WriteString(`\3c `)
		} else {
			out.WriteRune(char)
		}
	}
	if escaped || comment || quote != 0 || len(stack) != 0 {
		return "", fmt.Errorf("theme: incomplete CSS value")
	}
	return out.String(), nil
}

func declarations(variables []variable, token map[string]any, skip map[string]bool, namespace *themestyle.Namespace) (string, error) {
	var out strings.Builder
	for _, v := range variables {
		if skip[v.Name] {
			continue
		}
		value, exists := token[v.Name]
		if !exists {
			continue
		}
		var text string
		switch x := value.(type) {
		case bool:
			// Native cssinjs omits boolean values, including scalar/boolean unions.
			continue
		case string:
			text = x
		case float64:
			text = themeengine.NumberString(x)
			if !v.Unitless {
				text += "px"
			}
		default:
			return "", fmt.Errorf("theme: invalid CSS scalar %s", v.Name)
		}
		encoded, err := Value(text)
		if err != nil {
			return "", fmt.Errorf("theme: %s: %w", v.Name, err)
		}
		public := v.CSS
		if namespace != nil && namespace.Prefix == "ant" {
			public = v.defaultName
		} else if namespace != nil {
			public = themestyle.Escape(themestyle.Variable(namespace.Prefix, "", strings.TrimPrefix(v.CSS, "--ant-")))
		}
		out.WriteString(public)
		out.WriteByte(':')
		out.WriteString(encoded)
		out.WriteByte(';')
		if public != v.CSS {
			out.WriteString(v.CSS + ":var(" + public + ");")
		}
	}
	return out.String(), nil
}

// Validate checks all public scalar declarations without requiring graphics for
// components that may never be rendered. Graphics validate when their resource is used.
func Validate(id string, root bool, token map[string]any, components func(string) map[string]any, namespaces ...themestyle.Namespace) error {
	_, err := serialize(id, root, token, components, false, namespaces...)
	return err
}
func Serialize(id string, root bool, token map[string]any, components func(string) map[string]any, namespaces ...themestyle.Namespace) (string, error) {
	return serialize(id, root, token, components, true, namespaces...)
}
func serialize(id string, root bool, token map[string]any, components func(string) map[string]any, graphics bool, namespaces ...themestyle.Namespace) (string, error) {
	if !ValidID(id) {
		return "", fmt.Errorf("theme: invalid scope id %q", id)
	}
	selector := `[data-antgo-theme="` + id + `"]`
	var namespace *themestyle.Namespace
	if len(namespaces) > 0 {
		namespace = &namespaces[0]
	}
	global, err := declarations(rules.Global, token, nil, namespace)
	if err != nil {
		return "", err
	}
	var out strings.Builder
	if root {
		out.WriteString(":root,")
	}
	out.WriteString(selector)
	if namespace != nil && namespace.Key != "" {
		out.WriteString(",." + themestyle.Escape(namespace.Key))
	}
	out.WriteByte('{')
	out.WriteString(global)
	if graphics && components("Empty") != nil {
		palette, err := themeengine.EmptyColors(token)
		if err != nil {
			return "", err
		}
		keys := []string{}
		for key := range palette {
			keys = append(keys, key)
		}
		sort.Strings(keys)
		for _, key := range keys {
			value, ok := palette[key].(string)
			if !ok {
				return "", fmt.Errorf("empty: invalid palette %s", key)
			}
			encoded, err := Value(value)
			if err != nil {
				return "", err
			}
			_ = encoded // Illustration colors are native SVG attributes, not inherited variables.
		}
	}
	out.WriteByte('}')
	for _, name := range rules.names {
		definition := rules.Components[name]
		custom := components(name)
		if len(custom) == 0 {
			continue
		}
		globals, err := declarations(rules.Global, custom, definition.skip, namespace)
		if err != nil {
			return "", err
		}
		own, err := declarations(definition.Variables, custom, nil, namespace)
		if err != nil {
			return "", err
		}
		if globals == "" && own == "" {
			continue
		}
		selectors := []string{}
		for _, class := range definition.Selectors {
			selectors = append(selectors, class+selector)
			if namespace != nil && namespace.Key != "" {
				selectors = append(selectors, class+"."+themestyle.Escape(namespace.Key))
			}
		}
		out.WriteString(strings.Join(selectors, ","))
		out.WriteByte('{')
		out.WriteString(globals)
		out.WriteString(own)
		out.WriteByte('}')
	}
	return out.String(), nil
}
