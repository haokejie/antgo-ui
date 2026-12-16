package app

import (
	"bytes"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"math"
	"strconv"
)

var messageFields = []string{"top", "duration", "prefixCls", "getContainer", "transitionName", "maxCount", "rtl", "stack", "pauseOnHover", "classNames", "styles"}
var notificationFields = []string{"top", "bottom", "duration", "prefixCls", "getContainer", "placement", "maxCount", "rtl", "stack", "showProgress", "pauseOnHover", "closeIcon", "classNames", "styles"}

func object(fields map[string]protocol.ComputedValue) protocol.ComputedValue {
	return protocol.ComputedValue{Kind: "object", Object: &protocol.ComputedObject{Fields: fields}}
}
func encode(raw any) (protocol.ComputedValue, error) {
	data, e := json.Marshal(raw)
	if e != nil {
		return protocol.ComputedValue{}, e
	}
	d := json.NewDecoder(bytes.NewReader(data))
	d.UseNumber()
	var value any
	if e = d.Decode(&value); e != nil {
		return protocol.ComputedValue{}, e
	}
	return encodeJSON(value)
}
func encodeJSON(raw any) (protocol.ComputedValue, error) {
	switch v := raw.(type) {
	case nil:
		return protocol.ComputedValue{Kind: "null"}, nil
	case string, bool:
		data, e := json.Marshal(v)
		kind := "string"
		if _, ok := v.(bool); ok {
			kind = "boolean"
		}
		return protocol.ComputedValue{Kind: kind, Scalar: data}, e
	case json.Number:
		n, e := v.Float64()
		if e != nil || math.IsNaN(n) || math.IsInf(n, 0) {
			return protocol.ComputedValue{}, fmt.Errorf("app: configuration number must be finite")
		}
		text := v.String()
		return protocol.ComputedValue{Kind: "number", Number: &text}, nil
	case map[string]any:
		fields := map[string]protocol.ComputedValue{}
		for name, item := range v {
			child, e := encodeJSON(item)
			if e != nil {
				return protocol.ComputedValue{}, e
			}
			fields[name] = child
		}
		return object(fields), nil
	case []any:
		items := map[string]protocol.ComputedValue{}
		for index, item := range v {
			child, e := encodeJSON(item)
			if e != nil {
				return protocol.ComputedValue{}, e
			}
			items[strconv.Itoa(index)] = child
		}
		return protocol.ComputedValue{Kind: "array", Array: &protocol.ComputedArray{Length: len(v), Items: items}}, nil
	}
	return protocol.ComputedValue{}, fmt.Errorf("app: unsupported configuration value %T", raw)
}
func put[T any](fields map[string]protocol.ComputedValue, name string, v option.Value[T]) error {
	if !v.IsSet() {
		return nil
	}
	if v.IsNull() {
		fields[name] = protocol.ComputedValue{Kind: "null"}
		return nil
	}
	raw, _ := v.Get()
	node, e := encode(raw)
	if e == nil {
		fields[name] = node
	}
	return e
}
func containers(v option.Value[any]) (option.Value[any], error) {
	if !v.IsSet() || v.IsNull() {
		return v, nil
	}
	raw, _ := v.Get()
	switch c := raw.(type) {
	case string:
		return option.Some[any](c), nil
	case container.Ref:
		if e := c.Validate(); e != nil {
			return v, e
		}
		switch c.Kind() {
		case "element":
			return option.Some[any](`[id="` + semanticstyles.Quote(c.ID()) + `"]`), nil
		case "", "window", "null":
			return option.Some[any](""), nil
		}
	}
	return v, fmt.Errorf("app: GetContainer requires a selector or container.Ref")
}
func stack(v option.Value[any]) (option.Value[any], error) {
	if !v.IsSet() || v.IsNull() {
		return v, nil
	}
	raw, _ := v.Get()
	var threshold option.Value[float64]
	switch p := raw.(type) {
	case bool:
		return v, nil
	case message.StackConfig:
		threshold = p.Threshold
	case notification.StackConfig:
		threshold = p.Threshold
	default:
		return v, fmt.Errorf("app: Stack requires bool or a service StackConfig")
	}
	if threshold.IsNull() {
		return v, fmt.Errorf("app: stack threshold cannot be null")
	}
	out := map[string]any{}
	if n, ok := threshold.Get(); ok {
		out["threshold"] = n
	}
	return option.Some[any](out), nil
}
func dictionaries(fields map[string]protocol.ComputedValue, classes semantic.ClassNames, styles semantic.Styles) error {
	for name, value := range map[string]any{"classNames": classes, "styles": styles} {
		if name == "classNames" && classes == nil || name == "styles" && styles == nil {
			continue
		}
		node, e := encode(value)
		if e != nil {
			return e
		}
		fields[name] = node
	}
	return nil
}
func undefined(fields map[string]protocol.ComputedValue, names, allowed []string) error {
	valid := map[string]bool{}
	for _, name := range allowed {
		valid[name] = true
	}
	for _, name := range names {
		if !valid[name] {
			return fmt.Errorf("app: unknown undefined configuration field %q", name)
		}
		if _, ok := fields[name]; ok {
			return fmt.Errorf("app: configuration field %q is both specified and undefined", name)
		}
		fields[name] = protocol.ComputedValue{Kind: "undefined"}
	}
	return nil
}
func encodeMessage(p *MessageConfig) (protocol.ComputedValue, error) {
	fields := map[string]protocol.ComputedValue{}
	if p == nil {
		return object(fields), nil
	}
	for _, e := range []error{put(fields, "top", p.Top), put(fields, "duration", p.Duration), put(fields, "prefixCls", p.PrefixCls), put(fields, "transitionName", p.TransitionName), put(fields, "maxCount", p.MaxCount), put(fields, "pauseOnHover", p.PauseOnHover), put(fields, "rtl", p.RTL)} {
		if e != nil {
			return protocol.ComputedValue{}, e
		}
	}
	c, e := containers(p.GetContainer)
	if e != nil {
		return protocol.ComputedValue{}, e
	}
	if e = put(fields, "getContainer", c); e != nil {
		return protocol.ComputedValue{}, e
	}
	s, e := stack(p.Stack)
	if e != nil {
		return protocol.ComputedValue{}, e
	}
	if e = put(fields, "stack", s); e != nil {
		return protocol.ComputedValue{}, e
	}
	if e = dictionaries(fields, p.ClassNames, p.Styles); e != nil {
		return protocol.ComputedValue{}, e
	}
	if e = undefined(fields, p.Undefined, messageFields); e != nil {
		return protocol.ComputedValue{}, e
	}
	return object(fields), nil
}
func encodeNotification(p *NotificationConfig) (protocol.ComputedValue, error) {
	fields := map[string]protocol.ComputedValue{}
	if p == nil {
		return object(fields), nil
	}
	for _, e := range []error{put(fields, "top", p.Top), put(fields, "bottom", p.Bottom), put(fields, "duration", p.Duration), put(fields, "prefixCls", p.PrefixCls), put(fields, "placement", p.Placement), put(fields, "maxCount", p.MaxCount), put(fields, "pauseOnHover", p.PauseOnHover), put(fields, "rtl", p.RTL), put(fields, "showProgress", p.ShowProgress)} {
		if e != nil {
			return protocol.ComputedValue{}, e
		}
	}
	c, e := containers(p.GetContainer)
	if e != nil {
		return protocol.ComputedValue{}, e
	}
	if e = put(fields, "getContainer", c); e != nil {
		return protocol.ComputedValue{}, e
	}
	s, e := stack(p.Stack)
	if e != nil {
		return protocol.ComputedValue{}, e
	}
	if e = put(fields, "stack", s); e != nil {
		return protocol.ComputedValue{}, e
	}
	if p.CloseIcon.IsSet() {
		wire, e := contents.Encode(p.CloseIcon)
		if e != nil {
			return protocol.ComputedValue{}, fmt.Errorf("app: CloseIcon needs serializable content; use Holder Sources for Go content: %w", e)
		}
		fields["closeIcon"], e = encode(wire)
		if e != nil {
			return protocol.ComputedValue{}, e
		}
	}
	if e = dictionaries(fields, p.ClassNames, p.Styles); e != nil {
		return protocol.ComputedValue{}, e
	}
	if e = undefined(fields, p.Undefined, notificationFields); e != nil {
		return protocol.ComputedValue{}, e
	}
	return object(fields), nil
}
func fields(raw protocol.ComputedValue, allowed []string) (map[string]protocol.ComputedValue, error) {
	if raw.Kind != "object" || raw.Object == nil {
		return nil, fmt.Errorf("app: merged configuration must be an object")
	}
	valid := map[string]bool{}
	for _, name := range allowed {
		valid[name] = true
	}
	for name := range raw.Object.Fields {
		if !valid[name] {
			return nil, fmt.Errorf("app: unknown merged configuration field %q", name)
		}
	}
	return raw.Object.Fields, nil
}
func readOption[T any](fields map[string]protocol.ComputedValue, name string) (option.Value[T], error) {
	raw, ok := fields[name]
	if !ok || raw.Kind == "undefined" {
		return option.Value[T]{}, nil
	}
	if raw.Kind == "null" {
		return option.Null[T](), nil
	}
	data, e := computed.Plain(raw)
	if e != nil {
		return option.Value[T]{}, e
	}
	var out T
	if e = json.Unmarshal(data, &out); e != nil {
		return option.Value[T]{}, fmt.Errorf("app: invalid %s: %w", name, e)
	}
	return option.Some(out), nil
}
func readScalar[T any](fields map[string]protocol.ComputedValue, name string) (T, error) {
	var out T
	value, e := readOption[T](fields, name)
	if e != nil {
		return out, e
	}
	if value.IsNull() {
		return out, nil
	}
	out, _ = value.Get()
	return out, nil
}
func readStack(fields map[string]protocol.ComputedValue) (any, error) {
	raw, ok := fields["stack"]
	if !ok || raw.Kind == "undefined" || raw.Kind == "null" {
		return nil, nil
	}
	if raw.Kind == "boolean" {
		var flag bool
		if e := json.Unmarshal(raw.Scalar, &flag); e != nil {
			return nil, e
		}
		return flag, nil
	}
	values, e := fieldsObject(raw)
	if e != nil {
		return nil, e
	}
	for name := range values {
		if name != "threshold" {
			return nil, fmt.Errorf("app: invalid stack configuration property %q", name)
		}
	}
	threshold, e := readOption[float64](values, "threshold")
	if e != nil {
		return nil, e
	}
	return message.StackConfig{Threshold: threshold}, nil
}
func fieldsObject(raw protocol.ComputedValue) (map[string]protocol.ComputedValue, error) {
	if raw.Kind != "object" || raw.Object == nil {
		return nil, fmt.Errorf("app: expected configuration object")
	}
	return raw.Object.Fields, nil
}
func readClasses(values map[string]protocol.ComputedValue) (semantic.ClassNames, semantic.Styles, error) {
	classes, e := readScalar[semantic.ClassNames](values, "classNames")
	if e != nil {
		return nil, nil, e
	}
	styles, e := readScalar[semantic.Styles](values, "styles")
	return classes, styles, e
}
func messageHolder(raw protocol.ComputedValue, ref message.Ref, sources []message.Args) (message.HolderProps, error) {
	values, e := fields(raw, messageFields)
	if e != nil {
		return message.HolderProps{}, e
	}
	p := message.HolderProps{Ref: ref, Sources: sources}
	if p.Top, e = readScalar[any](values, "top"); e != nil {
		return p, e
	}
	if p.Duration, e = readOption[any](values, "duration"); e != nil {
		return p, e
	}
	if p.PrefixCls, e = readScalar[string](values, "prefixCls"); e != nil {
		return p, e
	}
	if p.TransitionName, e = readOption[string](values, "transitionName"); e != nil {
		return p, e
	}
	if p.MaxCount, e = readOption[float64](values, "maxCount"); e != nil {
		return p, e
	}
	if p.PauseOnHover, e = readOption[bool](values, "pauseOnHover"); e != nil {
		return p, e
	}
	if p.RTL, e = readOption[bool](values, "rtl"); e != nil {
		return p, e
	}
	if p.GetContainer, e = readScalar[any](values, "getContainer"); e != nil {
		return p, e
	}
	if p.Stack, e = readStack(values); e != nil {
		return p, e
	}
	p.ClassNames, p.Styles, e = readClasses(values)
	return p, e
}
func notificationHolder(raw protocol.ComputedValue, ref notification.Ref, sources []notification.Args) (notification.HolderProps, error) {
	values, e := fields(raw, notificationFields)
	if e != nil {
		return notification.HolderProps{}, e
	}
	p := notification.HolderProps{Ref: ref, Sources: sources}
	if p.Top, e = readOption[float64](values, "top"); e != nil {
		return p, e
	}
	if p.Bottom, e = readOption[float64](values, "bottom"); e != nil {
		return p, e
	}
	if p.Duration, e = readOption[any](values, "duration"); e != nil {
		return p, e
	}
	if p.PrefixCls, e = readScalar[string](values, "prefixCls"); e != nil {
		return p, e
	}
	if p.Placement, e = readScalar[notification.Placement](values, "placement"); e != nil {
		return p, e
	}
	if p.MaxCount, e = readOption[float64](values, "maxCount"); e != nil {
		return p, e
	}
	if p.PauseOnHover, e = readOption[bool](values, "pauseOnHover"); e != nil {
		return p, e
	}
	if p.RTL, e = readOption[bool](values, "rtl"); e != nil {
		return p, e
	}
	if p.ShowProgress, e = readOption[bool](values, "showProgress"); e != nil {
		return p, e
	}
	if p.GetContainer, e = readScalar[any](values, "getContainer"); e != nil {
		return p, e
	}
	if p.Stack, e = readStack(values); e != nil {
		return p, e
	}
	if s, ok := p.Stack.(message.StackConfig); ok {
		p.Stack = notification.StackConfig{Threshold: s.Threshold}
	}
	if raw, ok := values["closeIcon"]; ok && raw.Kind != "undefined" {
		data, e := computed.Plain(raw)
		if e != nil {
			return p, e
		}
		var node protocol.ContentNode
		if e = json.Unmarshal(data, &node); e != nil {
			return p, e
		}
		if p.CloseIcon, e = contents.Decode(&node); e != nil {
			return p, e
		}
	}
	p.ClassNames, p.Styles, e = readClasses(values)
	return p, e
}
