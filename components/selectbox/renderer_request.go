package selectbox

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/value"
	"math"
	"reflect"
	"strconv"
	"strings"
	"unicode/utf16"
	"unicode/utf8"
)

type rendererRequest struct {
	Version string         `json:"version"`
	Role    string         `json:"role"`
	Search  string         `json:"search"`
	Slots   []rendererSlot `json:"slots"`
}

type rendererSlot struct {
	Key      string         `json:"key"`
	Kind     string         `json:"kind"`
	Index    *int           `json:"index,omitempty"`
	Path     []int          `json:"path,omitempty"`
	Value    value.Value    `json:"value"`
	Label    value.Value    `json:"label"`
	Disabled bool           `json:"disabled"`
	Closable bool           `json:"closable"`
	IsMaxTag bool           `json:"isMaxTag"`
	Omitted  []rendererSlot `json:"omitted"`
}

// The endpoint accepts a finite two-level DTO, not a recursively extensible
// client tree. An omitted item cannot itself contain further omitted items.
func (rendererRequest) AntGoDataSchema() (json.RawMessage, error) {
	integer := protocol.Codec{Kind: "number", Format: pointer("integer")}
	properties := func() map[string]protocol.Codec {
		return map[string]protocol.Codec{
			"key": {Kind: "string"}, "kind": {Kind: "string"}, "index": integer,
			"path": {Kind: "array", Items: &integer}, "value": {Kind: "value"}, "label": {Kind: "value"},
			"disabled": {Kind: "boolean"}, "closable": {Kind: "boolean"}, "isMaxTag": {Kind: "boolean"},
		}
	}
	required := []string{"key", "kind", "value", "label", "disabled", "closable", "isMaxTag", "omitted"}
	leaf := properties()
	leaf["omitted"] = protocol.Codec{Kind: "array", Items: &protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{}, Required: []string{}}}
	slot := properties()
	slot["omitted"] = protocol.Codec{Kind: "array", Items: &protocol.Codec{Kind: "object", Properties: leaf, Required: required}}
	return protocol.Marshal("Codec", protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{
		"version": {Kind: "string"}, "role": {Kind: "string"}, "search": {Kind: "string"},
		"slots": {Kind: "array", Items: &protocol.Codec{Kind: "object", Properties: slot, Required: required}},
	}, Required: []string{"version", "role", "search", "slots"}})
}

func pointer[T any](v T) *T { return &v }

type rendererSource struct {
	path      []int
	record    optionRecord
	labels    map[string]string
	group     bool
	synthetic bool
	original  value.Value
}

func rendererPath(path []int) string {
	parts := make([]string, len(path))
	for i, index := range path {
		parts[i] = strconv.Itoa(index)
	}
	return strings.Join(parts, ".")
}

func (s *rendererState) indexSources() error {
	s.byPath = map[string]rendererSource{}
	s.byValue = map[string]rendererSource{}
	meta := map[string]map[string]string{}
	for _, entry := range s.data.Metadata {
		var labels map[string]string
		if entry.Labels != nil {
			if err := json.Unmarshal(entry.Labels, &labels); err != nil {
				return err
			}
		}
		meta[rendererPath(entry.Path)] = labels
	}
	add := func(record optionRecord, path []int, group bool, collect bool) error {
		source := rendererSource{path: path, record: record, labels: meta[rendererPath(path)], group: group}
		s.byPath[rendererPath(path)] = source
		if collect {
			v, err := rendererJSONValue(record[s.fields.Value])
			if err != nil {
				return err
			}
			key, err := rendererValueKey(v)
			if err != nil {
				return err
			}
			s.byValue[key] = source
		}
		return nil
	}
	for i, row := range s.data.Records {
		childrenRaw, group := row[s.fields.Options]
		// Native collect treats null options as a leaf, while flatten still
		// treats its property as a display group. Keep both literal contracts.
		collect := !group || string(childrenRaw) == "null"
		if err := add(row, []int{i}, group, collect); err != nil {
			return err
		}
		if group && string(childrenRaw) != "null" {
			var children []optionRecord
			if err := json.Unmarshal(childrenRaw, &children); err != nil {
				return err
			}
			for j, child := range children {
				if err := add(child, []int{i, j}, false, true); err != nil {
					return err
				}
			}
		}
	}
	return nil
}

func rendererValueKey(v value.Value) (string, error) {
	switch v.Kind() {
	case "undefined", "null":
		return v.Kind(), nil
	case "string":
		raw, err := v.JSON()
		if err != nil {
			return "", err
		}
		return "s:" + rendererStringKey(raw), nil
	case "number":
		n, err := v.Float64()
		if err != nil {
			return "", err
		}
		if n == 0 {
			n = 0 // Map/Set use SameValueZero, including -0.
		}
		if _, err = finiteNumber(n); err != nil {
			return "", err
		}
		return "n:" + strconv.FormatFloat(n, 'g', -1, 64), nil
	default:
		return "", fmt.Errorf("selectbox: renderer value must be a safe string, number, null or undefined")
	}
}

// JSON string equality is equality of JavaScript UTF-16 units, including lone
// surrogate escapes. Decoding to Go runes would conflate those with U+FFFD.
func rendererStringKey(raw []byte) string {
	units := []uint16{}
	for i := 1; i < len(raw)-1; {
		if raw[i] == '\\' {
			i++
			if raw[i] == 'u' {
				n, _ := strconv.ParseUint(string(raw[i+1:i+5]), 16, 16)
				units = append(units, uint16(n))
				i += 5
				continue
			}
			escapes := map[byte]uint16{'"': '"', '\\': '\\', '/': '/', 'b': '\b', 'f': '\f', 'n': '\n', 'r': '\r', 't': '\t'}
			units = append(units, escapes[raw[i]])
			i++
			continue
		}
		r, size := utf8.DecodeRune(raw[i : len(raw)-1])
		i += size
		units = append(units, utf16.Encode([]rune{r})...)
	}
	key := make([]byte, 0, len(units)*2)
	for _, unit := range units {
		key = append(key, byte(unit>>8), byte(unit))
	}
	return string(key)
}

func (s *rendererState) source(slot rendererSlot, window bool, search ...string) (rendererSource, bool, error) {
	key, err := rendererValueKey(slot.Value)
	if err != nil {
		return rendererSource{}, false, err
	}
	var source rendererSource
	var exists bool
	if len(slot.Path) != 0 {
		if len(slot.Path) > 2 {
			return source, false, fmt.Errorf("selectbox: renderer source exceeds the native group depth")
		}
		for _, index := range slot.Path {
			if index < 0 {
				return source, false, fmt.Errorf("selectbox: invalid renderer source path")
			}
		}
		source, exists = s.byPath[rendererPath(slot.Path)]
		if !exists {
			return source, false, fmt.Errorf("selectbox: renderer source path is not in this version")
		}
		v, err := rendererJSONValue(source.record[s.fields.Value])
		if window && source.group {
			v = value.Value{}
		}
		if err != nil {
			return source, false, err
		}
		actual, err := rendererValueKey(v)
		if err != nil || key != actual {
			return source, false, fmt.Errorf("selectbox: renderer source and value disagree")
		}
		if !window {
			chosen, found := s.byValue[key]
			if !found || !reflect.DeepEqual(chosen.path, source.path) {
				return source, false, fmt.Errorf("selectbox: renderer selection source disagrees with the option cache")
			}
		}
	} else {
		source, exists = s.byValue[key]
		if window && exists && s.mode == Tags && len(search) != 0 && search[0] != "" && slot.Value.Kind() == "string" && slot.Label.Kind() == "string" {
			rawSearch, _ := json.Marshal(search[0])
			searchKey := "s:" + rendererStringKey(rawSearch)
			labelKey, err := rendererValueKey(slot.Label)
			if err != nil {
				return source, false, err
			}
			if key == searchKey && labelKey == searchKey {
				disabled, err := source.property("disabled")
				if err != nil {
					return source, false, err
				}
				if rendererTruthy(disabled) {
					return source, false, fmt.Errorf("selectbox: disabled option cannot create a search tag")
				}
				synthetic, err := s.syntheticTagSource(slot)
				return synthetic, err == nil, err
			}
		}
		if !exists && s.mode == Tags {
			source, err = s.syntheticTagSource(slot)
			return source, err == nil, err
		}
		if window {
			return source, false, fmt.Errorf("selectbox: renderer window requires a source path")
		}
	}
	return source, exists, nil
}

func rendererTruthy(v value.Value) bool {
	switch v.Kind() {
	case "undefined", "null":
		return false
	case "boolean":
		var b bool
		return v.Decode(&b) == nil && b
	case "number":
		n, err := v.Float64()
		return err == nil && n != 0 && !math.IsNaN(n)
	case "string":
		raw, err := v.JSON()
		return err == nil && len(bytes.TrimSpace(raw)) > 2
	default:
		return true
	}
}

// Pinned Select.createTagOption creates exactly the mapped value and label
// fields; both are own properties even when their values are undefined. This
// source carries data only and cannot grant a Go label capability.
func (s *rendererState) syntheticTagSource(slot rendererSlot) (rendererSource, error) {
	label := slot.Label
	if label.IsNull() || label.IsUndefined() {
		label = slot.Value
	}
	if _, err := rendererNode(label); err != nil {
		return rendererSource{}, err
	}
	fields := map[string]protocol.ComputedValue{}
	for _, entry := range []struct {
		name string
		v    value.Value
	}{{s.fields.Value, slot.Value}, {s.fields.Label, label}} {
		raw, err := entry.v.MarshalJSON()
		if err != nil {
			return rendererSource{}, err
		}
		var wire protocol.ComputedValue
		if err = json.Unmarshal(raw, &wire); err != nil {
			return rendererSource{}, err
		}
		fields[entry.name] = wire
	}
	original, err := rendererComputed(protocol.ComputedValue{Kind: "object", Object: &protocol.ComputedObject{Fields: fields}})
	return rendererSource{synthetic: true, original: original}, err
}

func (s rendererSource) property(name string) (value.Value, error) {
	if s.synthetic {
		v, _, err := s.original.Lookup(name)
		return v, err
	}
	return rendererJSONValue(s.record[name])
}

func (s rendererSource) optionValue() (value.Value, error) {
	if s.synthetic {
		return s.original, nil
	}
	raw, err := json.Marshal(s.record)
	if err != nil {
		return value.Value{}, err
	}
	return rendererJSONValue(raw)
}

func (s *rendererState) validateRequest(request rendererRequest) error {
	if request.Version != s.config.Version {
		return fmt.Errorf("selectbox: renderer source version changed")
	}
	if _, ok := s.banks[request.Role]; !ok || request.Slots == nil || len(request.Slots) > 4096 {
		return fmt.Errorf("selectbox: invalid renderer role or slots")
	}
	keys := map[string]bool{}
	budget := 100000
	checkValues := func(slot rendererSlot) error {
		for _, v := range []value.Value{slot.Value, slot.Label} {
			raw, err := v.MarshalJSON()
			if err != nil {
				return err
			}
			var wire protocol.ComputedValue
			if err = json.Unmarshal(raw, &wire); err != nil {
				return err
			}
			if err = rendererValueBudget(wire, &budget); err != nil {
				return err
			}
		}
		return nil
	}
	labels := map[int]string{}
	rememberLabel := func(slot rendererSlot) error {
		encoded, err := json.Marshal(struct {
			Value, Label value.Value
			Path         []int
			Disabled     bool
		}{slot.Value, slot.Label, slot.Path, slot.Disabled})
		if err != nil {
			return err
		}
		if previous, ok := labels[*slot.Index]; ok && previous != string(encoded) {
			return fmt.Errorf("selectbox: inconsistent renderer snapshots for one display index")
		}
		labels[*slot.Index] = string(encoded)
		return nil
	}
	for _, slot := range request.Slots {
		if err := checkValues(slot); err != nil {
			return err
		}
		for _, omitted := range slot.Omitted {
			if err := checkValues(omitted); err != nil {
				return err
			}
		}
		if slot.Key == "" || len(slot.Key) > 512 || strings.ContainsRune(slot.Key, '\x00') || keys[slot.Key] {
			return fmt.Errorf("selectbox: invalid or duplicate renderer slot key")
		}
		keys[slot.Key] = true
		if slot.Omitted == nil {
			return fmt.Errorf("selectbox: renderer omitted list must be an array")
		}
		if slot.Index != nil && *slot.Index < 0 {
			return fmt.Errorf("selectbox: renderer index must be nonnegative")
		}
		switch request.Role + "/" + slot.Kind {
		case "window/option":
			if slot.Index == nil || slot.IsMaxTag || slot.Closable || len(slot.Omitted) != 0 {
				return fmt.Errorf("selectbox: invalid renderer option descriptor")
			}
			if _, _, err := s.source(slot, true, request.Search); err != nil {
				return err
			}
		case "selection/label", "selection/tag":
			if slot.Index == nil || slot.IsMaxTag || len(slot.Omitted) != 0 || slot.Kind == "tag" && s.config.Tag == nil {
				return fmt.Errorf("selectbox: invalid renderer selection descriptor")
			}
			if _, err := s.labelInfo(slot); err != nil {
				return err
			}
			if err := rememberLabel(slot); err != nil {
				return err
			}
		case "selection/rest":
			if slot.Index != nil || len(slot.Path) != 0 || !slot.Value.IsUndefined() || !slot.IsMaxTag || slot.Closable || slot.Disabled {
				return fmt.Errorf("selectbox: invalid renderer rest descriptor")
			}
			for _, omitted := range slot.Omitted {
				if omitted.Kind != "label" || omitted.Index == nil || *omitted.Index < 0 || len(omitted.Omitted) != 0 || omitted.IsMaxTag {
					return fmt.Errorf("selectbox: invalid renderer omitted selection")
				}
				if _, err := s.labelInfo(omitted); err != nil {
					return err
				}
				if err := rememberLabel(omitted); err != nil {
					return err
				}
			}
		case "popup/popup":
			if s.config.Popup == nil || slot.Index != nil || len(slot.Path) != 0 || !slot.Value.IsUndefined() || len(slot.Omitted) != 0 || slot.IsMaxTag || slot.Closable || slot.Disabled {
				return fmt.Errorf("selectbox: invalid renderer popup descriptor")
			}
		default:
			return fmt.Errorf("selectbox: renderer slot kind does not belong to its role")
		}
	}
	return nil
}

// A tiny computed sparse array can describe billions of logical entries; the
// HTTP byte limit alone must not authorize that allocation during rendering.
func rendererValueBudget(v protocol.ComputedValue, budget *int) error {
	*budget--
	if v.Array != nil {
		*budget -= v.Array.Length
		if *budget < 0 {
			return fmt.Errorf("selectbox: renderer value size limit")
		}
		for _, child := range v.Array.Items {
			if err := rendererValueBudget(child, budget); err != nil {
				return err
			}
		}
	}
	if v.Object != nil {
		for _, child := range v.Object.Fields {
			if err := rendererValueBudget(child, budget); err != nil {
				return err
			}
		}
	}
	if *budget < 0 {
		return fmt.Errorf("selectbox: renderer value size limit")
	}
	return nil
}
