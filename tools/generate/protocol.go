package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"go/format"
	"os"
	"sort"
	"strings"
)

type schemaField struct {
	Type          string   `json:"type"`
	Optional      bool     `json:"optional,omitempty"`
	Enum          []string `json:"enum,omitempty"`
	PreserveEmpty bool     `json:"preserveEmpty,omitempty"`
}
type schemaDefinition struct {
	Version int                               `json:"version"`
	Types   map[string]map[string]schemaField `json:"types"`
}

func generateProtocol() error {
	raw, err := os.ReadFile("internal/schema/protocol.json")
	if err != nil {
		return err
	}
	var schema schemaDefinition
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err = dec.Decode(&schema); err != nil {
		return err
	}
	if schema.Version < 1 {
		return fmt.Errorf("invalid protocol version")
	}
	var goCode, tsCode strings.Builder
	fmt.Fprintf(&goCode, "// Code generated from internal/schema/protocol.json; DO NOT EDIT.\npackage protocol\nimport \"encoding/json\"\nconst Version = %d\nconst schemaJSON = %q\n", schema.Version, string(raw))
	fmt.Fprintf(&tsCode, "// Code generated from internal/schema/protocol.json; DO NOT EDIT.\nimport { validate } from '../shared/schema';\nexport const VERSION = %d;\nexport type JSONValue = null | boolean | number | string | JSONValue[] | { [key: string]: JSONValue };\nexport const definitions = %s as const;\n", schema.Version, strings.TrimSpace(string(raw)))
	for _, name := range sortedKeys(schema.Types) {
		fmt.Fprintf(&goCode, "type %s struct {\n", name)
		fmt.Fprintf(&tsCode, "export type %s = {\n", name)
		for _, fieldName := range sortedKeys(schema.Types[name]) {
			field := schema.Types[name][fieldName]
			goType, tsType, err := schemaType(field.Type, schema.Types)
			if err != nil {
				return fmt.Errorf("%s.%s: %w", name, fieldName, err)
			}
			collection := strings.HasPrefix(goType, "[]") || strings.HasPrefix(goType, "map[")
			if field.PreserveEmpty && (!field.Optional || !collection) {
				return fmt.Errorf("%s.%s: preserveEmpty requires an optional collection", name, fieldName)
			}
			if len(field.Enum) > 0 {
				if field.Type != "string" {
					return fmt.Errorf("enum requires string")
				}
				var values []string
				for _, v := range field.Enum {
					b, _ := json.Marshal(v)
					values = append(values, string(b))
				}
				tsType = strings.Join(values, " | ")
			}
			optional := ""
			jsonTag := fieldName
			if field.Optional {
				optional = "?"
				jsonTag += ",omitempty"
				if field.PreserveEmpty || !collection && goType != "json.RawMessage" {
					goType = "*" + goType
				}
			}
			goName := strings.ToUpper(fieldName[:1]) + fieldName[1:]
			fmt.Fprintf(&goCode, "%s %s `json:%q`\n", goName, goType, jsonTag)
			fmt.Fprintf(&tsCode, "%s%s: %s;\n", fieldName, optional, tsType)
		}
		goCode.WriteString("}\n")
		tsCode.WriteString("};\n")
		fmt.Fprintf(&tsCode, "export function parse%s(value: unknown): %s { validate(definitions.types, %q, value); return value as %s; }\n", name, name, name, name)
	}
	formatted, err := format.Source([]byte(goCode.String()))
	if err != nil {
		return err
	}
	if err = os.MkdirAll("internal/protocol", 0755); err != nil {
		return err
	}
	if err = os.MkdirAll("internal/browser/generated", 0755); err != nil {
		return err
	}
	if err = os.WriteFile("internal/protocol/types_gen.go", formatted, 0644); err != nil {
		return err
	}
	return os.WriteFile("internal/browser/generated/protocol.ts", []byte(tsCode.String()), 0644)
}
func schemaType(name string, types map[string]map[string]schemaField) (string, string, error) {
	if suffix, ok := strings.CutPrefix(name, "[]"); ok {
		g, t, e := schemaType(suffix, types)
		return "[]" + g, "(" + t + ")[]", e
	}
	if suffix, ok := strings.CutPrefix(name, "map:"); ok {
		g, t, e := schemaType(suffix, types)
		return "map[string]" + g, "Record<string," + t + ">", e
	}
	switch name {
	case "integer":
		return "int", "number", nil
	case "number":
		return "float64", "number", nil
	case "boolean":
		return "bool", "boolean", nil
	case "string":
		return "string", "string", nil
	case "json":
		return "json.RawMessage", "JSONValue", nil
	}
	if _, ok := types[name]; !ok {
		return "", "", fmt.Errorf("unknown schema type %q", name)
	}
	return name, name, nil
}
func sortedKeys[V any](m map[string]V) []string {
	keys := make([]string, 0, len(m))
	for key := range m {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	return keys
}
