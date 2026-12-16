package modal

import (
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"maps"
	"math"
	"reflect"
	"slices"
	"strconv"
	"strings"
)

func cloneButton(p *button.Props) *button.Props {
	if p == nil {
		return nil
	}
	v := *p
	v.Attrs = maps.Clone(p.Attrs)
	v.Style = maps.Clone(p.Style)
	v.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	v.Events = slices.Clone(p.Events)
	return &v
}
func clone(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.BodyAttrs = maps.Clone(p.BodyAttrs)
	p.WrapAttrs = maps.Clone(p.WrapAttrs)
	p.MaskAttrs = maps.Clone(p.MaskAttrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Style = maps.Clone(p.Style)
	p.RootStyle = maps.Clone(p.RootStyle)
	p.BodyStyle = maps.Clone(p.BodyStyle)
	p.MaskStyle = maps.Clone(p.MaskStyle)
	p.WrapStyle = maps.Clone(p.WrapStyle)
	p.OkButtonProps = cloneButton(p.OkButtonProps)
	p.CancelButtonProps = cloneButton(p.CancelButtonProps)
	if p.OkButtonLoading != nil {
		v := *p.OkButtonLoading
		p.OkButtonLoading = &v
	}
	if p.CancelButtonLoading != nil {
		v := *p.CancelButtonLoading
		p.CancelButtonLoading = &v
	}
	if p.Focusable != nil {
		v := *p.Focusable
		p.Focusable = &v
	}
	if p.MousePosition != nil {
		v := *p.MousePosition
		p.MousePosition = &v
	}
	if v := reflect.ValueOf(p.Width); v.IsValid() && v.Kind() == reflect.Map && v.Type().Key().Kind() == reflect.String {
		copy := map[string]any{}
		for _, key := range v.MapKeys() {
			copy[key.String()] = v.MapIndex(key).Interface()
		}
		p.Width = copy
	}
	switch v := p.Mask.(type) {
	case *MaskConfig:
		if v != nil {
			copy := *v
			p.Mask = &copy
		}
	}
	switch v := p.Closable.(type) {
	case ClosableConfig:
		v.Attrs = maps.Clone(v.Attrs)
		p.Closable = v
	case *ClosableConfig:
		if v != nil {
			copy := *v
			copy.Attrs = maps.Clone(v.Attrs)
			p.Closable = &copy
		}
	}
	return p
}
func dimensions(raw any) (protocol.ComputedValue, map[string]protocol.ComputedValue, error) {
	scalar := protocol.ComputedValue{Kind: "undefined"}
	responsive := map[string]protocol.ComputedValue{}
	v := reflect.ValueOf(raw)
	if v.IsValid() && v.Kind() == reflect.Map {
		if v.Type().Key().Kind() != reflect.String {
			return scalar, nil, fmt.Errorf("modal: responsive widths require string breakpoint keys")
		}
		for _, k := range v.MapKeys() {
			name := k.String()
			if !slices.Contains([]string{"xs", "sm", "md", "lg", "xl", "xxl", "xxxl"}, name) {
				return scalar, nil, fmt.Errorf("modal: unknown width breakpoint %q", name)
			}
			value, err := dimension(v.MapIndex(k).Interface())
			if err != nil {
				return scalar, nil, err
			}
			if value.Kind != "undefined" && value.Kind != "null" {
				responsive[name] = value
			}
		}
		return scalar, responsive, nil
	}
	if raw == nil {
		raw = 520
	}
	scalar, err := dimension(raw)
	return scalar, responsive, err
}
func dimension(raw any) (protocol.ComputedValue, error) {
	out := protocol.ComputedValue{Kind: "undefined"}
	if raw == nil {
		return out, nil
	}
	if v, ok := raw.(value.Value); ok {
		data, err := v.MarshalJSON()
		if err != nil {
			return out, err
		}
		out, err = computed.Decode(data)
		if err != nil {
			return out, err
		}
	} else {
		v := reflect.ValueOf(raw)
		switch v.Kind() {
		case reflect.String:
			out.Kind = "string"
			out.Scalar, _ = json.Marshal(v.String())
		case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64, reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64, reflect.Float32, reflect.Float64:
			var n float64
			switch v.Kind() {
			case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
				n = float64(v.Int())
			case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
				n = float64(v.Uint())
			default:
				n = v.Float()
			}
			text := strconv.FormatFloat(n, 'g', -1, 64)
			if n == 0 && math.Signbit(n) {
				text = "-0"
			}
			out = protocol.ComputedValue{Kind: "number", Number: &text}
		default:
			return out, fmt.Errorf("modal: dimensions require number or string")
		}
	}
	switch out.Kind {
	case "undefined", "null":
	case "number":
		n, err := computed.Number(*out.Number)
		if err != nil || math.IsInf(n, 0) || math.IsNaN(n) || math.Abs(n) > 9007199254740991 {
			return out, fmt.Errorf("modal: finite safe dimension required")
		}
	case "string":
		var text string
		if err := json.Unmarshal(out.Scalar, &text); err != nil {
			return out, err
		}
		if err := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"root": {"width": text}}}, "root"); err != nil {
			return out, err
		}
	default:
		return out, fmt.Errorf("modal: invalid dimension")
	}
	return out, nil
}
func maskConfig(raw any) (MaskConfig, error) {
	switch v := raw.(type) {
	case nil:
		return MaskConfig{}, nil
	case bool:
		return MaskConfig{Enabled: option.Some(v)}, nil
	case MaskConfig:
		return v, nil
	case *MaskConfig:
		if v != nil {
			return *v, nil
		}
		return MaskConfig{}, nil
	}
	return MaskConfig{}, fmt.Errorf("modal: Mask requires bool or MaskConfig")
}
func mergedMask(local, parent any, legacy option.Value[bool]) (enabled, blur, closable bool, err error) {
	a, err := maskConfig(parent)
	if err != nil {
		return false, false, false, err
	}
	b, err := maskConfig(local)
	if err != nil {
		return false, false, false, err
	}
	enabled = b.Enabled.Or(a.Enabled.Or(true))
	blur = b.Blur.Or(a.Blur.Or(false))
	closable = b.Closable.Or(legacy.Or(a.Closable.Or(true)))
	return
}

type closeState struct {
	enabled, disabled bool
	icon              content.Node
	attrs             templ.Attributes
}

func closeConfig(raw any, icon content.Node) (*ClosableConfig, bool, error) {
	if (raw == nil || raw == false) && (raw == false || icon.IsSet() && (icon.Kind() == "null" || icon.Kind() == "bool" && !icon.BoolValue())) {
		return nil, true, nil
	}
	var result *ClosableConfig
	switch v := raw.(type) {
	case nil:
	case bool:
		result = &ClosableConfig{}
	case ClosableConfig:
		copy := v
		result = &copy
	case *ClosableConfig:
		if v != nil {
			copy := *v
			result = &copy
		}
	default:
		return nil, false, fmt.Errorf("modal: Closable requires bool or ClosableConfig")
	}
	if icon.IsSet() && icon.Kind() == "bool" && icon.BoolValue() && result == nil {
		result = &ClosableConfig{}
	}
	if icon.IsSet() && !icon.IsNullish() && icon.Kind() != "bool" {
		if result == nil {
			result = &ClosableConfig{}
		}
		if !result.CloseIcon.IsSet() {
			result.CloseIcon = icon
		}
	}
	return result, false, nil
}
func mergedClose(p Props, defaults *config.ModalConfig) (closeState, error) {
	parent, off, err := closeConfig(defaults.Closable, defaults.CloseIcon)
	if err != nil {
		return closeState{}, err
	}
	local, localOff, err := closeConfig(p.Closable, p.CloseIcon)
	if err != nil {
		return closeState{}, err
	}
	result := closeState{enabled: true, attrs: templ.Attributes{}}
	if localOff || local == nil && off {
		result.enabled = false
		return result, nil
	}
	for _, v := range []*ClosableConfig{parent, local} {
		if v == nil {
			continue
		}
		if v.Disabled.IsSet() {
			result.disabled = v.Disabled.Or(false)
		}
		if v.CloseIcon.IsSet() {
			result.icon = v.CloseIcon
		}
		for key, value := range v.Attrs {
			result.attrs[key] = value
		}
	}
	result.attrs, err = renderCloseAttrs(result.attrs)
	if err != nil {
		return result, err
	}
	return result, result.icon.Validate()
}
func renderCloseAttrs(attrs templ.Attributes) (templ.Attributes, error) {
	var err error
	attrs, err = render.NativeAttributes(attrs)
	if err != nil {
		return nil, err
	}
	for key := range attrs {
		if !strings.HasPrefix(key, "aria-") && !strings.HasPrefix(key, "data-") {
			return nil, fmt.Errorf("modal: close attrs require aria/data attributes")
		}
		if strings.HasPrefix(strings.ToLower(key), "data-antgo-") {
			return nil, fmt.Errorf("modal: close attribute is framework-owned")
		}
	}
	return attrs, nil
}
func target(raw any, inherited string) (inline bool, selector string, err error) {
	if inherited != "" {
		selector = "[id=" + strconv.Quote(inherited) + "]"
	}
	switch v := raw.(type) {
	case nil:
	case bool:
		if v {
			return false, "", fmt.Errorf("modal: GetContainer only accepts false")
		}
		inline = true
		selector = ""
	case string:
		selector = v
	case container.Ref:
		if err = v.Validate(); err != nil {
			return
		}
		switch v.Kind() {
		case "element":
			selector = "[id=" + strconv.Quote(v.ID()) + "]"
		case "window":
			err = fmt.Errorf("modal: Window is not an HTMLElement container")
		case "null":
			selector = ""
		case "":
		default:
			err = fmt.Errorf("modal: invalid container")
		}
	default:
		err = fmt.Errorf("modal: GetContainer requires false, selector or container.Ref")
	}
	return
}
