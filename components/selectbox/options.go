// Package selectbox provides Ant Design Select for Go/templ SSR.
package selectbox

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"math"
	"reflect"
	"strconv"
	"unicode/utf8"
)

// FieldNames maps the original option record. Empty fields use the native
// defaults; an empty GroupLabel follows the resolved Label.
type FieldNames struct{ Label, Value, Options, GroupLabel string }

func (f FieldNames) resolved() (protocol.SelectFieldNames, error) {
	if f.Label == "" {
		f.Label = "label"
	}
	if f.Value == "" {
		f.Value = "value"
	}
	if f.Options == "" {
		f.Options = "options"
	}
	if f.GroupLabel == "" {
		f.GroupLabel = f.Label
	}
	for _, name := range []string{f.Label, f.Value, f.Options, f.GroupLabel} {
		if !utf8.ValidString(name) {
			return protocol.SelectFieldNames{}, fmt.Errorf("selectbox: invalid UTF-8 field name")
		}
	}
	return protocol.SelectFieldNames{Label: f.Label, Value: f.Value, Options: f.Options, GroupLabel: f.GroupLabel}, nil
}

// Option adapts typed Go declarations or an original JSON record. Data is
// snapshotted as JSON when New is called. Explicit typed fields only fill absent
// record fields; collisions fail instead of silently overwriting caller data.
// A non-nil Options slice declares a group, including an explicitly empty one.
type Option struct {
	Data      any
	Value     any
	Label     content.Node
	Options   []Option
	Disabled  bool
	Title     option.Value[string]
	Key       key.Value
	Class     string
	Style     semantic.Style
	dataError error
}

type optionRecord = map[string]json.RawMessage
type optionContent struct {
	ID    string
	Node  content.Node
	Group bool
}
type optionStyle struct {
	Key   string
	Style semantic.Style
}
type optionData struct {
	Records  []optionRecord
	Content  []optionContent
	Metadata []protocol.SelectOptionMetadata
	Styles   []optionStyle
}

func rawValue(value any) (json.RawMessage, error) {
	if value == nil {
		return json.RawMessage("null"), nil
	}
	rv := reflect.ValueOf(value)
	switch rv.Kind() {
	case reflect.String:
		return json.Marshal(rv.String())
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n := rv.Int()
		if n > 9007199254740991 || n < -9007199254740991 {
			return nil, fmt.Errorf("selectbox: unsafe numeric option value")
		}
		return json.RawMessage(strconv.FormatInt(n, 10)), nil
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		n := rv.Uint()
		if n > 9007199254740991 {
			return nil, fmt.Errorf("selectbox: unsafe numeric option value")
		}
		return json.RawMessage(strconv.FormatUint(n, 10)), nil
	case reflect.Float32, reflect.Float64:
		n := rv.Float()
		if math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
			return nil, fmt.Errorf("selectbox: option number must be finite and safe")
		}
		if n == 0 {
			return json.RawMessage("0"), nil
		}
		if rv.Kind() == reflect.Float32 {
			return json.Marshal(float32(n))
		}
		return json.Marshal(n)
	default:
		return nil, fmt.Errorf("selectbox: option value must be string, number or null; got %T", value)
	}
}

// snapshotOptions creates the component's immutable JSON source. The private
// error is returned during rendering, following the component constructor API.
func cloneOptions(options []Option) []Option {
	budget := 100000
	return cloneOptionList(options, 0, &budget)
}
func cloneOptionList(options []Option, depth int, budget *int) []Option {
	if options == nil {
		return nil
	}
	if depth > 64 || len(options) > *budget {
		return []Option{{dataError: fmt.Errorf("selectbox: option data size limit")}}
	}
	*budget -= len(options)
	result := make([]Option, len(options))
	for i, item := range options {
		item.Style = semanticstyles.MergeStyle(item.Style)
		if options[i].Style == nil {
			item.Style = nil
		}
		if item.Data != nil && item.dataError == nil {
			encoded, err := json.Marshal(item.Data)
			if err == nil {
				var object optionRecord
				if err = json.Unmarshal(encoded, &object); err == nil && object == nil {
					err = fmt.Errorf("selectbox: Option.Data requires a JSON object")
				}
			}
			item.dataError = err
			item.Data = json.RawMessage(append([]byte(nil), encoded...))
		}
		item.Options = cloneOptionList(item.Options, depth+1, budget)
		result[i] = item
	}
	return result
}

func prepareOptions(owner string, options []Option, fields protocol.SelectFieldNames) (optionData, error) {
	result := optionData{Records: []optionRecord{}, Content: []optionContent{}, Metadata: []protocol.SelectOptionMetadata{}, Styles: []optionStyle{}}
	budget := 100000
	var visitTyped func([]Option, []int, int) ([]optionRecord, error)
	var visitRaw func([]optionRecord, []int, int) ([]optionRecord, error)
	validateLabel := func(raw json.RawMessage) error {
		var value any
		if err := json.Unmarshal(raw, &value); err != nil {
			return err
		}
		var visit func(any, int) error
		visit = func(value any, depth int) error {
			if depth > 64 {
				return fmt.Errorf("selectbox: label depth limit")
			}
			switch v := value.(type) {
			case nil, bool, string, float64:
				return nil
			case []any:
				for _, item := range v {
					if err := visit(item, depth+1); err != nil {
						return err
					}
				}
				return nil
			default:
				return fmt.Errorf("selectbox: JSON label must be a scalar or array; Go content requires Label")
			}
		}
		return visit(value, 0)
	}
	validate := func(record optionRecord, path []int, labels map[string]string, depth int) error {
		budget--
		if budget < 0 || depth > 64 {
			return fmt.Errorf("selectbox: option data size limit")
		}
		// Native collect/flatten never enter a direct group child again. Its
		// deeper records are application data, not additional render sources.
		if depth > 1 {
			return nil
		}
		if raw, ok := record[fields.Value]; ok {
			var value any
			if err := json.Unmarshal(raw, &value); err != nil {
				return err
			}
			if _, err := rawValue(value); err != nil {
				return err
			}
		}
		group := false
		if _, ok := record[fields.Options]; ok {
			group = depth == 0
		}
		labelField := fields.Label
		if group {
			labelField = fields.GroupLabel
		}
		if raw, ok := record[labelField]; ok && labels[labelField] == "" {
			if err := validateLabel(raw); err != nil {
				return err
			}
		}
		if raw, ok := record["disabled"]; ok && string(raw) != "null" {
			var disabled bool
			if err := json.Unmarshal(raw, &disabled); err != nil {
				return fmt.Errorf("selectbox: disabled requires boolean or null: %w", err)
			}
		}
		if raw, ok := record["className"]; ok && string(raw) != "null" {
			var class string
			if err := json.Unmarshal(raw, &class); err != nil {
				return fmt.Errorf("selectbox: className requires string or null: %w", err)
			}
		}
		metadata := protocol.SelectOptionMetadata{Path: append([]int{}, path...)}
		if len(labels) > 0 {
			var err error
			metadata.Labels, err = json.Marshal(labels)
			if err != nil {
				return err
			}
		}
		if raw, ok := record["style"]; ok && string(raw) != "null" {
			var style semantic.Style
			if err := json.Unmarshal(raw, &style); err != nil {
				return fmt.Errorf("selectbox: option style requires kebab-case string declarations: %w", err)
			}
			if style == nil {
				return fmt.Errorf("selectbox: option style requires an object or null")
			}
			if err := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"option": style}}, "option"); err != nil {
				return err
			}
			id := strconv.Itoa(len(result.Styles))
			result.Styles = append(result.Styles, optionStyle{Key: id, Style: style})
			metadata.StyleKey = &id
		}
		if len(metadata.Labels) > 0 || metadata.StyleKey != nil {
			result.Metadata = append(result.Metadata, metadata)
		}
		return nil
	}
	visitRaw = func(rows []optionRecord, path []int, depth int) ([]optionRecord, error) {
		if depth > 64 {
			return nil, fmt.Errorf("selectbox: option data size limit")
		}
		if rows == nil {
			return nil, nil
		}
		for i, row := range rows {
			if row == nil {
				return nil, fmt.Errorf("selectbox: option must be a JSON object")
			}
			ownPath := append(append([]int{}, path...), i)
			if raw, ok := row[fields.Options]; depth == 0 && ok && string(raw) != "null" {
				var children []optionRecord
				if err := json.Unmarshal(raw, &children); err != nil {
					return nil, fmt.Errorf("selectbox: mapped options requires an array or null: %w", err)
				}
				if _, err := visitRaw(children, ownPath, depth+1); err != nil {
					return nil, err
				}
			}
			if err := validate(row, ownPath, nil, depth); err != nil {
				return nil, err
			}
		}
		return rows, nil
	}
	visitTyped = func(list []Option, path []int, depth int) ([]optionRecord, error) {
		if depth > 64 {
			return nil, fmt.Errorf("selectbox: option data size limit")
		}
		rows := make([]optionRecord, 0, len(list))
		for i, o := range list {
			if o.dataError != nil {
				return nil, o.dataError
			}
			ownPath := append(append([]int{}, path...), i)
			record := optionRecord{}
			hasData := o.Data != nil
			if hasData {
				raw, err := json.Marshal(o.Data)
				if err != nil {
					return nil, err
				}
				if err = json.Unmarshal(raw, &record); err != nil {
					return nil, fmt.Errorf("selectbox: Option.Data requires a JSON object: %w", err)
				}
				if record == nil {
					return nil, fmt.Errorf("selectbox: Option.Data requires a JSON object")
				}
			}
			put := func(name string, value any) error {
				if _, exists := record[name]; exists {
					return fmt.Errorf("selectbox: typed option field conflicts with data field %q", name)
				}
				raw, err := json.Marshal(value)
				if err == nil {
					record[name] = raw
				}
				return err
			}
			var children []optionRecord
			if o.Options != nil {
				if _, exists := record[fields.Options]; exists {
					return nil, fmt.Errorf("selectbox: typed options conflicts with data field %q", fields.Options)
				}
				var err error
				children, err = visitTyped(o.Options, ownPath, depth+1)
				if err != nil {
					return nil, err
				}
				if err = put(fields.Options, children); err != nil {
					return nil, err
				}
			} else if raw, ok := record[fields.Options]; depth == 0 && ok && string(raw) != "null" {
				if err := json.Unmarshal(raw, &children); err != nil {
					return nil, fmt.Errorf("selectbox: mapped options requires an array or null: %w", err)
				}
				if _, err := visitRaw(children, ownPath, depth+1); err != nil {
					return nil, err
				}
			}
			_, hasChildren := record[fields.Options]
			group := depth == 0 && hasChildren
			if o.Value != nil || !hasData && !hasChildren {
				raw, err := rawValue(o.Value)
				if err != nil {
					return nil, err
				}
				if err = put(fields.Value, raw); err != nil {
					return nil, err
				}
			}
			labels := map[string]string{}
			if err := o.Label.Validate(); err != nil {
				return nil, err
			}
			if o.Label.IsSet() {
				name := fields.Label
				if group {
					name = fields.GroupLabel
				}
				var value any
				switch o.Label.Kind() {
				case "null":
					value = nil
				case "text":
					value = o.Label.TextValue()
				case "number":
					value = o.Label.NumberValue()
				case "bool":
					value = o.Label.BoolValue()
				case "view", "ref", "builtin":
					if depth > 1 {
						return nil, fmt.Errorf("selectbox: Go label outside the native one-level group display requires an explicit renderer strategy")
					}
					id := owner + "-label-" + strconv.Itoa(len(result.Content))
					value = map[string]string{"content": id}
					labels[name] = id
					result.Content = append(result.Content, optionContent{ID: id, Node: o.Label, Group: group})
				default:
					return nil, fmt.Errorf("selectbox: invalid label declaration")
				}
				if err := put(name, value); err != nil {
					return nil, err
				}
			}
			if o.Disabled {
				if err := put("disabled", true); err != nil {
					return nil, err
				}
			}
			if o.Title.IsNull() {
				if err := put("title", nil); err != nil {
					return nil, err
				}
			} else if title, ok := o.Title.Get(); ok {
				if err := put("title", title); err != nil {
					return nil, err
				}
			}
			if o.Key.IsSet() {
				if err := put("key", o.Key.Canonical()); err != nil {
					return nil, err
				}
			}
			if o.Class != "" {
				if err := put("className", o.Class); err != nil {
					return nil, err
				}
			}
			if o.Style != nil {
				if err := put("style", o.Style); err != nil {
					return nil, err
				}
			}
			if err := validate(record, ownPath, labels, depth); err != nil {
				return nil, err
			}
			rows = append(rows, record)
		}
		return rows, nil
	}
	var err error
	result.Records, err = visitTyped(options, []int{}, 0)
	return result, err
}
