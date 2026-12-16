package treeselect

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"maps"
	"math"
	"reflect"
	"strconv"
	"strings"
	"unicode/utf8"
)

type nodeRecord = map[string]json.RawMessage
type nodeContent struct {
	ID, Field string
	Path      []int
	Node      content.Node
}
type nodeData struct {
	Records []json.RawMessage
	Content []nodeContent
}

func (f FieldNames) resolved() (protocol.TreeSelectFieldNames, error) {
	if f.Value == "" {
		f.Value = "value"
	}
	if f.Children == "" {
		f.Children = "children"
	}
	for _, name := range []string{f.Label, f.Value, f.Children} {
		if !utf8.ValidString(name) {
			return protocol.TreeSelectFieldNames{}, fmt.Errorf("treeselect: invalid UTF-8 field name")
		}
	}
	return protocol.TreeSelectFieldNames{Label: f.Label, Value: f.Value, Children: f.Children}, nil
}
func freezeNodes(nodes []Node) []Node {
	if nodes == nil {
		return nil
	}
	out := make([]Node, len(nodes))
	for i, p := range nodes {
		out[i] = p
		out[i].Children = freezeNodes(p.Children)
		out[i].Attrs = maps.Clone(p.Attrs)
		out[i].Style = maps.Clone(p.Style)
		if p.Data != nil {
			raw, e := json.Marshal(p.Data)
			out[i].dataError = e
			if e == nil {
				out[i].dataRaw = bytes.Clone(raw)
				out[i].Data = json.RawMessage(bytes.Clone(raw))
			}
		}
	}
	return out
}
func scalarValue(raw any) (json.RawMessage, bool, error) {
	switch v := raw.(type) {
	case nil:
		return nil, false, nil
	case option.Value[any]:
		if v.IsNull() {
			return json.RawMessage("null"), true, nil
		}
		data, ok := v.Get()
		if !ok {
			return nil, false, nil
		}
		if data == nil {
			return json.RawMessage("null"), true, nil
		}
		return scalarValue(data)
	case value.Value:
		if v.IsUndefined() {
			return nil, false, nil
		}
		encoded, e := v.JSON()
		if e != nil {
			return nil, false, e
		}
		return scalarJSON(encoded)
	case json.Number:
		return scalarJSON(json.RawMessage(v.String()))
	case key.Value:
		if !v.IsSet() {
			return nil, false, nil
		}
		var parts []string
		if e := json.Unmarshal([]byte(v.Canonical()), &parts); e != nil {
			return nil, false, e
		}
		if len(parts) != 2 {
			return nil, false, fmt.Errorf("treeselect: invalid key declaration")
		}
		if parts[0] == "string" {
			encoded, _ := json.Marshal(parts[1])
			return encoded, true, nil
		}
		return scalarJSON(json.RawMessage(parts[1]))
	}
	rv := reflect.ValueOf(raw)
	switch rv.Kind() {
	case reflect.String:
		encoded, e := json.Marshal(rv.String())
		return encoded, true, e
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n := rv.Int()
		if n > 9007199254740991 || n < -9007199254740991 {
			return nil, false, fmt.Errorf("treeselect: unsafe numeric value")
		}
		return json.RawMessage(strconv.FormatInt(n, 10)), true, nil
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		n := rv.Uint()
		if n > 9007199254740991 {
			return nil, false, fmt.Errorf("treeselect: unsafe numeric value")
		}
		return json.RawMessage(strconv.FormatUint(n, 10)), true, nil
	case reflect.Float32, reflect.Float64:
		n := rv.Float()
		if math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
			return nil, false, fmt.Errorf("treeselect: value must be finite and safe")
		}
		encoded, e := json.Marshal(raw)
		return encoded, true, e
	}
	return nil, false, fmt.Errorf("treeselect: value/key requires a string or finite safe number; got %T", raw)
}
func scalarJSON(raw json.RawMessage) (json.RawMessage, bool, error) {
	var v any
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.UseNumber()
	if e := decoder.Decode(&v); e != nil {
		return nil, false, e
	}
	switch v := v.(type) {
	case nil:
		return json.RawMessage("null"), true, nil
	case string:
		return bytes.Clone(raw), true, nil
	case json.Number:
		n, e := v.Float64()
		if e == nil && !math.IsNaN(n) && !math.IsInf(n, 0) && math.Abs(n) <= 9007199254740991 {
			return bytes.Clone(raw), true, nil
		}
	}
	return nil, false, fmt.Errorf("treeselect: value/key requires a string, null or finite safe number")
}
func nodeJSON(node content.Node, id string) (json.RawMessage, error) {
	if e := node.Validate(); e != nil {
		return nil, e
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
		return json.Marshal(map[string]string{"content": id})
	}
}
func sourceID(owner string, path []int, field string) string {
	sum := sha256.Sum256([]byte(pathKey(path) + "\x00" + field))
	return fmt.Sprintf("%s-node-%x", owner, sum[:8])
}
func pathKey(path []int) string {
	parts := make([]string, len(path))
	for i, n := range path {
		parts[i] = strconv.Itoa(n)
	}
	return strings.Join(parts, ".")
}
func prepareNodes(owner string, nodes []Node, fields protocol.TreeSelectFieldNames) (nodeData, error) {
	out := nodeData{Records: []json.RawMessage{}, Content: []nodeContent{}}
	title := fields.Label
	if title == "" {
		title = "title"
	}
	budget := 100000
	var walk func([]Node, []int, int) ([]json.RawMessage, error)
	walk = func(items []Node, parent []int, depth int) ([]json.RawMessage, error) {
		if depth > 32 {
			return nil, fmt.Errorf("treeselect: tree depth limit")
		}
		records := []json.RawMessage{}
		for i, p := range items {
			budget--
			if budget < 0 {
				return nil, fmt.Errorf("treeselect: tree size limit")
			}
			if p.dataError != nil {
				return nil, p.dataError
			}
			route := append(append([]int{}, parent...), i)
			record := nodeRecord{}
			if p.Data != nil {
				raw := p.dataRaw
				if raw == nil {
					var e error
					raw, e = json.Marshal(p.Data)
					if e != nil {
						return nil, e
					}
				}
				if e := json.Unmarshal(raw, &record); e != nil || record == nil {
					return nil, fmt.Errorf("treeselect: Node.Data requires an object")
				}
			}
			put := func(name string, raw json.RawMessage) error {
				if raw == nil {
					return nil
				}
				if _, present := record[name]; present {
					return fmt.Errorf("treeselect: duplicate node field %q", name)
				}
				record[name] = raw
				return nil
			}
			for _, entry := range []struct {
				name string
				data any
			}{{fields.Value, p.Value}, {"key", p.Key}} {
				raw, set, e := scalarValue(entry.data)
				if e != nil {
					return nil, e
				}
				if set {
					if e = put(entry.name, raw); e != nil {
						return nil, e
					}
				}
			}
			for _, entry := range []struct {
				name string
				node content.Node
			}{{title, p.Title}, {"label", p.Label}, {"icon", p.Icon}, {"switcherIcon", p.SwitcherIcon}} {
				if !entry.node.IsSet() {
					continue
				}
				id := sourceID(owner, route, entry.name)
				raw, e := nodeJSON(entry.node, id)
				if e != nil {
					return nil, e
				}
				if e = put(entry.name, raw); e != nil {
					return nil, e
				}
				if entry.node.Kind() == "view" || entry.node.Kind() == "ref" || entry.node.Kind() == "builtin" {
					out.Content = append(out.Content, nodeContent{ID: id, Field: entry.name, Path: route, Node: entry.node})
				}
			}
			for _, entry := range []struct {
				name  string
				value option.Value[bool]
			}{{"checkable", p.Checkable}, {"selectable", p.Selectable}, {"isLeaf", p.IsLeaf}} {
				if entry.value.IsNull() {
					if e := put(entry.name, json.RawMessage("null")); e != nil {
						return nil, e
					}
				} else if n, ok := entry.value.Get(); ok {
					raw, _ := json.Marshal(n)
					if e := put(entry.name, raw); e != nil {
						return nil, e
					}
				}
			}
			for _, entry := range []struct {
				name  string
				value bool
			}{{"disabled", p.Disabled}, {"disableCheckbox", p.DisableCheckbox}} {
				if entry.value {
					if e := put(entry.name, json.RawMessage("true")); e != nil {
						return nil, e
					}
				}
			}
			if p.Class != "" {
				raw, _ := json.Marshal(p.Class)
				if e := put("className", raw); e != nil {
					return nil, e
				}
			}
			if p.Style != nil {
				if e := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"node": p.Style}}, "node"); e != nil {
					return nil, e
				}
				raw, e := json.Marshal(p.Style)
				if e != nil {
					return nil, e
				}
				if e = put("style", raw); e != nil {
					return nil, e
				}
			}
			if e := render.Attributes(p.Attrs, "class", "style", "children", "title", "value", "key"); e != nil {
				return nil, e
			}
			for name, v := range p.Attrs {
				raw, e := json.Marshal(v)
				if e != nil {
					return nil, e
				}
				if e = put(name, raw); e != nil {
					return nil, e
				}
			}
			if p.Children != nil {
				children, e := walk(p.Children, route, depth+1)
				if e != nil {
					return nil, e
				}
				raw, e := json.Marshal(children)
				if e != nil {
					return nil, e
				}
				if e = put(fields.Children, raw); e != nil {
					return nil, e
				}
			}
			raw, e := json.Marshal(record)
			if e != nil {
				return nil, e
			}
			records = append(records, raw)
		}
		return records, nil
	}
	var e error
	out.Records, e = walk(nodes, nil, 0)
	if e != nil {
		return out, e
	}
	allowed := map[string]bool{}
	for _, source := range out.Content {
		allowed[pathKey(source.Path)+"\x00"+source.Field] = true
	}
	var label func(json.RawMessage, int) error
	label = func(raw json.RawMessage, depth int) error {
		if depth > 32 {
			return fmt.Errorf("treeselect: label depth limit")
		}
		var v any
		decoder := json.NewDecoder(bytes.NewReader(raw))
		decoder.UseNumber()
		if e := decoder.Decode(&v); e != nil {
			return e
		}
		switch v.(type) {
		case nil, bool, string, json.Number:
			return nil
		case []any:
			var items []json.RawMessage
			if e := json.Unmarshal(raw, &items); e != nil {
				return e
			}
			for _, child := range items {
				if e := label(child, depth+1); e != nil {
					return e
				}
			}
			return nil
		default:
			return fmt.Errorf("treeselect: object labels/icons require a typed Go content source")
		}
	}
	var validate func([]json.RawMessage, []int, int) error
	validate = func(records []json.RawMessage, parent []int, depth int) error {
		if depth > 32 {
			return fmt.Errorf("treeselect: tree depth limit")
		}
		for i, raw := range records {
			record := nodeRecord{}
			if e := json.Unmarshal(raw, &record); e != nil || record == nil {
				return fmt.Errorf("treeselect: tree nodes require objects")
			}
			route := append(append([]int{}, parent...), i)
			for _, name := range []string{fields.Value, "key"} {
				if raw, exists := record[name]; exists {
					if _, _, e := scalarJSON(raw); e != nil {
						return e
					}
				}
			}
			names := []string{title, "label", "icon", "switcherIcon"}
			if fields.Label == "" {
				names = append(names, "title")
			}
			for _, name := range names {
				if raw, exists := record[name]; exists && !allowed[pathKey(route)+"\x00"+name] {
					if e := label(raw, 0); e != nil {
						return e
					}
				}
			}
			if raw, exists := record[fields.Children]; exists && string(raw) != "null" {
				var children []json.RawMessage
				if e := json.Unmarshal(raw, &children); e != nil {
					return fmt.Errorf("treeselect: children require an array")
				}
				if e := validate(children, route, depth+1); e != nil {
					return e
				}
			}
		}
		return nil
	}
	return out, validate(out.Records, nil, 0)
}

func lineJSON(raw any) (json.RawMessage, error) {
	switch v := raw.(type) {
	case nil:
		return json.RawMessage("false"), nil
	case bool:
		return json.Marshal(v)
	case LineConfig:
		out := map[string]json.RawMessage{}
		if v.ShowLeafIcon != nil {
			node, e := boolNode(v.ShowLeafIcon)
			if e != nil {
				return nil, e
			}
			value, e := nodeJSON(node, "tree-leaf")
			if e != nil {
				return nil, e
			}
			out["showLeafIcon"] = value
		}
		return json.Marshal(out)
	case *LineConfig:
		if v == nil {
			return json.RawMessage("false"), nil
		}
		return lineJSON(*v)
	default:
		return nil, fmt.Errorf("treeselect: TreeLine requires bool or LineConfig")
	}
}
