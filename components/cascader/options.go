package cascader

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"math"
	"strconv"
	"strings"
	"unicode/utf8"
)

type optionRecord = map[string]json.RawMessage

func (f FieldNames) resolved() (protocol.CascaderFieldNames, error) {
	if f.Label == "" {
		f.Label = "label"
	}
	if f.Value == "" {
		f.Value = "value"
	}
	if f.Children == "" {
		f.Children = "children"
	}
	for _, s := range []string{f.Label, f.Value, f.Children} {
		if !utf8.ValidString(s) {
			return protocol.CascaderFieldNames{}, fmt.Errorf("cascader: invalid field name")
		}
	}
	return protocol.CascaderFieldNames{Label: f.Label, Value: f.Value, Children: f.Children}, nil
}
func cloneOptions(options []Option) []Option {
	if options == nil {
		return nil
	}
	out := make([]Option, len(options))
	for i, p := range options {
		out[i] = p
		out[i].Children = cloneOptions(p.Children)
		if p.Data != nil {
			raw, err := json.Marshal(p.Data)
			out[i].dataError = err
			if err == nil {
				out[i].Data = json.RawMessage(bytes.Clone(raw))
			}
		}
	}
	return out
}
func optionValue(v any) (json.RawMessage, bool, error) {
	if v == nil {
		return nil, false, nil
	}
	switch v := v.(type) {
	case option.Value[any]:
		if v.IsNull() {
			return json.RawMessage("null"), true, nil
		}
		raw, ok := v.Get()
		if !ok {
			return nil, false, nil
		}
		if raw == nil {
			return json.RawMessage("null"), true, nil
		}
		return optionValue(raw)
	case value.Value:
		if v.IsUndefined() {
			return nil, false, nil
		}
		raw, err := v.JSON()
		return raw, true, err
	}
	raw, err := json.Marshal(v)
	if err != nil {
		return nil, false, err
	}
	var primitive any
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	if err = decoder.Decode(&primitive); err != nil {
		return nil, false, err
	}
	switch v := primitive.(type) {
	case string:
		return raw, true, nil
	case json.Number:
		n, e := v.Float64()
		if e == nil && !math.IsNaN(n) && !math.IsInf(n, 0) && math.Abs(n) <= 9007199254740991 {
			return raw, true, nil
		}
	}
	return nil, false, fmt.Errorf("cascader: option value requires a string or finite safe number")
}
func nodeJSON(node content.Node, source string) (json.RawMessage, error) {
	if err := node.Validate(); err != nil {
		return nil, err
	}
	switch node.Kind() {
	case "":
		return nil, nil
	case "null":
		return json.RawMessage("null"), nil
	case "text":
		return json.Marshal(node.TextValue())
	case "number":
		return json.Marshal(node.NumberValue())
	case "bool":
		return json.Marshal(node.BoolValue())
	default:
		return json.Marshal(map[string]string{"content": source})
	}
}
func prepareOptions(options []Option, fields protocol.CascaderFieldNames) ([]json.RawMessage, map[string]content.Node, error) {
	labels := map[string]content.Node{}
	var walk func([]Option, []int, int) ([]json.RawMessage, error)
	walk = func(items []Option, parent []int, depth int) ([]json.RawMessage, error) {
		if depth > 32 {
			return nil, fmt.Errorf("cascader: option depth limit")
		}
		records := []json.RawMessage{}
		for i, p := range items {
			if p.dataError != nil {
				return nil, p.dataError
			}
			route := append(append([]int{}, parent...), i)
			key := routeKey(route)
			record := optionRecord{}
			if p.Data != nil {
				raw, e := json.Marshal(p.Data)
				if e != nil {
					return nil, e
				}
				if e = json.Unmarshal(raw, &record); e != nil || record == nil {
					return nil, fmt.Errorf("cascader: Option.Data requires an object")
				}
			}
			put := func(name string, raw json.RawMessage) error {
				if raw == nil {
					return nil
				}
				if _, ok := record[name]; ok {
					return fmt.Errorf("cascader: duplicate option field %q", name)
				}
				record[name] = raw
				return nil
			}
			raw, set, e := optionValue(p.Value)
			if e != nil {
				return nil, e
			}
			if set {
				if e = put(fields.Value, raw); e != nil {
					return nil, e
				}
			}
			if p.Label.IsSet() {
				raw, e = nodeJSON(p.Label, "label:"+key)
				if e != nil {
					return nil, e
				}
				if e = put(fields.Label, raw); e != nil {
					return nil, e
				}
				labels[key] = p.Label
			}
			if p.Disabled {
				if e = put("disabled", json.RawMessage("true")); e != nil {
					return nil, e
				}
			}
			if p.DisableCheckbox {
				if e = put("disableCheckbox", json.RawMessage("true")); e != nil {
					return nil, e
				}
			}
			if p.IsLeaf.IsNull() {
				return nil, fmt.Errorf("cascader: IsLeaf cannot be null")
			}
			if leaf, ok := p.IsLeaf.Get(); ok {
				raw, _ = json.Marshal(leaf)
				if e = put("isLeaf", raw); e != nil {
					return nil, e
				}
			}
			if p.Children != nil {
				children, e := walk(p.Children, route, depth+1)
				if e != nil {
					return nil, e
				}
				raw, e = json.Marshal(children)
				if e != nil {
					return nil, e
				}
				if e = put(fields.Children, raw); e != nil {
					return nil, e
				}
			}
			encoded, e := json.Marshal(record)
			if e != nil {
				return nil, e
			}
			records = append(records, encoded)
		}
		return records, nil
	}
	out, e := walk(options, nil, 0)
	if e != nil {
		return nil, nil, e
	}
	var labelValue func(json.RawMessage, int) error
	labelValue = func(raw json.RawMessage, depth int) error {
		if depth > 32 {
			return fmt.Errorf("cascader: label depth limit")
		}
		var item any
		decoder := json.NewDecoder(bytes.NewReader(raw))
		decoder.UseNumber()
		if err := decoder.Decode(&item); err != nil {
			return err
		}
		switch item.(type) {
		case nil, bool, string, json.Number:
			return nil
		case []any:
			var items []json.RawMessage
			if err := json.Unmarshal(raw, &items); err != nil {
				return err
			}
			for _, child := range items {
				if err := labelValue(child, depth+1); err != nil {
					return err
				}
			}
			return nil
		default:
			return fmt.Errorf("cascader: object labels require Option.Label Go content")
		}
	}
	var validate func([]json.RawMessage, []int, int) error
	validate = func(records []json.RawMessage, parent []int, depth int) error {
		if depth > 32 {
			return fmt.Errorf("cascader: option depth limit")
		}
		for i, raw := range records {
			record := optionRecord{}
			if err := json.Unmarshal(raw, &record); err != nil || record == nil {
				return fmt.Errorf("cascader: options require objects")
			}
			route := append(append([]int{}, parent...), i)
			if raw, ok := record[fields.Value]; ok && string(raw) != "null" {
				var value any
				decoder := json.NewDecoder(bytes.NewReader(raw))
				decoder.UseNumber()
				if err := decoder.Decode(&value); err != nil {
					return err
				}
				if _, _, err := optionValue(value); err != nil {
					return err
				}
			}
			if raw, ok := record[fields.Label]; ok {
				node, typed := labels[routeKey(route)]
				if !typed || node.Kind() != "view" && node.Kind() != "ref" && node.Kind() != "builtin" {
					if err := labelValue(raw, 0); err != nil {
						return err
					}
				}
			}
			if raw, ok := record[fields.Children]; ok && string(raw) != "null" {
				var children []json.RawMessage
				if err := json.Unmarshal(raw, &children); err != nil {
					return fmt.Errorf("cascader: children require an array")
				}
				if err := validate(children, route, depth+1); err != nil {
					return err
				}
			}
		}
		return nil
	}
	if e = validate(out, nil, 0); e != nil {
		return nil, nil, e
	}
	return out, labels, nil
}
func routeKey(route []int) string {
	parts := make([]string, len(route))
	for i, n := range route {
		parts[i] = strconv.Itoa(n)
	}
	return strings.Join(parts, ".")
}
