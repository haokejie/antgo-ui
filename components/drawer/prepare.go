package drawer

import (
	"encoding/json"
	"fmt"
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

	"github.com/a-h/templ"
)

func clone(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Style = maps.Clone(p.Style)
	p.RootStyle = maps.Clone(p.RootStyle)
	p.HeaderStyle = maps.Clone(p.HeaderStyle)
	p.BodyStyle = maps.Clone(p.BodyStyle)
	p.FooterStyle = maps.Clone(p.FooterStyle)
	p.ContentWrapperStyle = maps.Clone(p.ContentWrapperStyle)
	p.MaskStyle = maps.Clone(p.MaskStyle)
	p.DrawerStyle = maps.Clone(p.DrawerStyle)
	if p.Focusable != nil {
		v := *p.Focusable
		p.Focusable = &v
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
	switch v := p.Push.(type) {
	case *PushConfig:
		if v != nil {
			copy := *v
			p.Push = &copy
		}
	}
	switch v := p.Resizable.(type) {
	case *ResizeConfig:
		if v != nil {
			copy := *v
			p.Resizable = &copy
		}
	}
	return p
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
			return out, fmt.Errorf("drawer: dimensions require number or string")
		}
	}
	switch out.Kind {
	case "undefined", "null":
	case "number":
		n, err := computed.Number(*out.Number)
		if err != nil || math.IsInf(n, 0) || math.IsNaN(n) || math.Abs(n) > 9007199254740991 {
			return out, fmt.Errorf("drawer: finite safe dimension required")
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
		return out, fmt.Errorf("drawer: invalid dimension")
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
	return MaskConfig{}, fmt.Errorf("drawer: Mask requires bool or MaskConfig")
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
	placement         string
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
		return nil, false, fmt.Errorf("drawer: Closable requires bool or ClosableConfig")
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
func mergedClose(p Props, defaults *config.DrawerConfig) (closeState, error) {
	parent, off, err := closeConfig(defaults.Closable, defaults.CloseIcon)
	if err != nil {
		return closeState{}, err
	}
	local, localOff, err := closeConfig(p.Closable, p.CloseIcon)
	if err != nil {
		return closeState{}, err
	}
	result := closeState{enabled: true, placement: "start", attrs: templ.Attributes{}}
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
	raw := p.Closable
	if raw == nil {
		raw = defaults.Closable
	}
	var position string
	switch v := raw.(type) {
	case ClosableConfig:
		position = v.Placement
	case *ClosableConfig:
		if v != nil {
			position = v.Placement
		}
	}
	if position != "" && position != "start" && position != "end" {
		return result, fmt.Errorf("drawer: invalid close placement")
	}
	if position == "end" {
		result.placement = "end"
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
			return nil, fmt.Errorf("drawer: close attrs require aria/data attributes")
		}
		if strings.HasPrefix(strings.ToLower(key), "data-antgo-") {
			return nil, fmt.Errorf("drawer: close attribute is framework-owned")
		}
	}
	return attrs, nil
}
func push(raw any) (protocol.ComputedValue, bool, error) {
	inherited := false
	var distance any
	switch v := raw.(type) {
	case nil:
		inherited = true
		distance = 180
	case bool:
		inherited = v
		if !v {
			distance = 0
		} else {
			distance = 180
		}
	case PushConfig:
		distance = v.Distance
		if distance == nil {
			distance = 180
			inherited = true
		}
	case *PushConfig:
		if v == nil {
			distance = 180
			inherited = true
		} else {
			distance = v.Distance
			if distance == nil {
				distance = 180
				inherited = true
			}
		}
	default:
		return protocol.ComputedValue{}, false, fmt.Errorf("drawer: Push requires bool or PushConfig")
	}
	wire, err := dimension(distance)
	return wire, inherited, err
}
func resizeConfig(raw any) (bool, ResizeConfig, error) {
	switch v := raw.(type) {
	case nil:
		return false, ResizeConfig{}, nil
	case bool:
		return v, ResizeConfig{}, nil
	case ResizeConfig:
		return true, v, nil
	case *ResizeConfig:
		if v != nil {
			return true, *v, nil
		}
		return false, ResizeConfig{}, nil
	}
	return false, ResizeConfig{}, fmt.Errorf("drawer: Resizable requires bool or ResizeConfig")
}
func target(raw any, inherited string) (inline bool, selector string, err error) {
	if inherited != "" {
		selector = "[id=" + strconv.Quote(inherited) + "]"
	}
	switch v := raw.(type) {
	case nil:
	case bool:
		if v {
			return false, "", fmt.Errorf("drawer: GetContainer only accepts false")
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
			err = fmt.Errorf("drawer: Window is not an HTMLElement container")
		case "null":
			selector = ""
		case "":
		default:
			err = fmt.Errorf("drawer: invalid container")
		}
	default:
		err = fmt.Errorf("drawer: GetContainer requires false, selector or container.Ref")
	}
	return
}
