package slider

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"math"
	"reflect"
	"slices"
	"strconv"
)

func clone[T any](p Props[T]) Props[T] {
	p.Value = cloneOption(p.Value)
	p.DefaultValue = cloneOption(p.DefaultValue)
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.HandleDisabledWhen = slices.Clone(p.HandleDisabledWhen)
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Marks = slices.Clone(p.Marks)
	for i := range p.Marks {
		p.Marks[i].Style = maps.Clone(p.Marks[i].Style)
	}
	p.RailStyle = maps.Clone(p.RailStyle)
	p.HandleStyle = cloneStyle(p.HandleStyle)
	p.TrackStyle = cloneStyle(p.TrackStyle)
	p.DotStyle = cloneStyle(p.DotStyle)
	p.ActiveDotStyle = cloneStyle(p.ActiveDotStyle)
	if v, ok := p.Disabled.([]bool); ok {
		p.Disabled = slices.Clone(v)
	}
	if v, ok := p.Range.(*RangeConfig); ok && v != nil {
		q := *v
		p.Range = &q
	}
	if v, ok := p.TabIndex.([]int); ok {
		p.TabIndex = slices.Clone(v)
	}
	if v, ok := p.TabIndex.([]float64); ok {
		p.TabIndex = slices.Clone(v)
	}
	for _, target := range []*any{&p.AriaLabelForHandle, &p.AriaLabelledByForHandle, &p.AriaDescribedByForHandle} {
		if v, ok := (*target).([]string); ok {
			*target = slices.Clone(v)
		}
	}
	if v, ok := p.AriaValueTextFormatterForHandle.([]expr.Expression); ok {
		p.AriaValueTextFormatterForHandle = slices.Clone(v)
	}
	if p.Tooltip != nil {
		v := *p.Tooltip
		v.Props = tooltip.CloneProps(v.Props)
		p.Tooltip = &v
	}
	return p
}

// Slider合法值只有数值、数值列表和不可变value.Value；冻结可变列表与指针。
func cloneOption[T any](v option.Value[T]) option.Value[T] {
	data, ok := v.Get()
	if !ok {
		return v
	}
	r := reflect.ValueOf(data)
	if !r.IsValid() {
		return v
	}
	switch r.Kind() {
	case reflect.Slice:
		if r.Type().Elem().Kind() >= reflect.Int && r.Type().Elem().Kind() <= reflect.Float64 {
			q := reflect.MakeSlice(r.Type(), r.Len(), r.Len())
			reflect.Copy(q, r)
			return option.Some(q.Interface().(T))
		}
	case reflect.Pointer:
		if !r.IsNil() && r.Elem().Kind() >= reflect.Int && r.Elem().Kind() <= reflect.Float64 {
			q := reflect.New(r.Type().Elem())
			q.Elem().Set(r.Elem())
			return option.Some(q.Interface().(T))
		}
	}
	return v
}
func cloneStyle(raw any) any {
	switch v := raw.(type) {
	case semantic.Style:
		return maps.Clone(v)
	case []semantic.Style:
		out := make([]semantic.Style, len(v))
		for i, s := range v {
			out[i] = maps.Clone(s)
		}
		return out
	default:
		return raw
	}
}
func finite(v float64) bool { return !math.IsNaN(v) && !math.IsInf(v, 0) }
func number(v float64) protocol.ComputedValue {
	n := strconv.FormatFloat(v, 'g', -1, 64)
	return protocol.ComputedValue{Kind: "number", Number: &n}
}
func rangeValue(raw any) (bool, RangeConfig, error) {
	switch v := raw.(type) {
	case nil:
		return false, RangeConfig{}, nil
	case bool:
		return v, RangeConfig{}, nil
	case RangeConfig:
		return true, v, nil
	case *RangeConfig:
		if v == nil {
			return false, RangeConfig{}, nil
		}
		return true, *v, nil
	default:
		return false, RangeConfig{}, fmt.Errorf("slider: Range requires bool or RangeConfig")
	}
}
func disabledValue(raw any, inherited bool) (any, error) {
	switch v := raw.(type) {
	case nil:
		return inherited, nil
	case bool:
		return v, nil
	case []bool:
		return append([]bool{}, v...), nil
	default:
		return nil, fmt.Errorf("slider: Disabled requires bool or []bool")
	}
}
func styles(raw any) ([]protocol.SemanticStyle, error) {
	switch v := raw.(type) {
	case nil:
		return []protocol.SemanticStyle{}, nil
	case semantic.Style:
		return []protocol.SemanticStyle{semanticstyles.OrderedStyle("all", v)}, nil
	case []semantic.Style:
		out := make([]protocol.SemanticStyle, len(v))
		for i, s := range v {
			out[i] = semanticstyles.OrderedStyle("", s)
		}
		return out, nil
	default:
		return nil, fmt.Errorf("slider: legacy style requires semantic.Style or []semantic.Style")
	}
}
func dotStyle(raw any, value float64) (protocol.SemanticStyle, error) {
	switch v := raw.(type) {
	case nil:
		return semanticstyles.OrderedStyle(""), nil
	case semantic.Style:
		return semanticstyles.OrderedStyle("", v), nil
	case func(float64) semantic.Style:
		return semanticstyles.OrderedStyle("", maps.Clone(v(value))), nil
	default:
		return protocol.SemanticStyle{}, fmt.Errorf("slider: dot style requires semantic.Style or func(float64) semantic.Style")
	}
}
func expression(raw expr.Expression) (protocol.Expression, error) {
	data, err := raw.JSON(false)
	if err != nil {
		return protocol.Expression{}, err
	}
	return protocol.Decode[protocol.Expression]("Expression", data)
}
func expressions(raw any) ([]protocol.Expression, error) {
	out := []protocol.Expression{}
	switch v := raw.(type) {
	case nil:
		return out, nil
	case expr.Expression:
		e, err := expression(v)
		return []protocol.Expression{e}, err
	case []expr.Expression:
		for _, e := range v {
			q, err := expression(e)
			if err != nil {
				return nil, err
			}
			out = append(out, q)
		}
		return out, nil
	default:
		return nil, fmt.Errorf("slider: aria formatter requires expr.Expression or []expr.Expression")
	}
}
func numericOption(name string, v option.Value[float64], fallback float64) (float64, error) {
	if v.IsNull() {
		return 0, fmt.Errorf("slider: %s cannot be null", name)
	}
	n := v.Or(fallback)
	if !finite(n) {
		return 0, fmt.Errorf("slider: %s must be finite", name)
	}
	return n, nil
}
func indexed(raw any, kind string, fallback any) (any, error) {
	if raw == nil {
		return fallback, nil
	}
	v := reflect.ValueOf(raw)
	if v.Kind() == reflect.Slice {
		out := []any{}
		for i := 0; i < v.Len(); i++ {
			n, err := indexed(v.Index(i).Interface(), kind, nil)
			if err != nil {
				return nil, err
			}
			if reflect.ValueOf(n).Kind() == reflect.Slice {
				return nil, fmt.Errorf("slider: nested indexed property")
			}
			out = append(out, n)
		}
		return out, nil
	}
	switch kind {
	case "number":
		switch v.Kind() {
		case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
			return float64(v.Int()), nil
		case reflect.Float32, reflect.Float64:
			if finite(v.Float()) {
				return v.Float(), nil
			}
		}
	case "string":
		if v.Kind() == reflect.String {
			return v.String(), nil
		}
	}
	return nil, fmt.Errorf("slider: indexed property requires %s or []%s", kind, kind)
}
func nullRaw(c protocol.Codec) json.RawMessage {
	if c.Kind == "value" {
		return json.RawMessage(`{"kind":"null"}`)
	}
	return json.RawMessage("null")
}
