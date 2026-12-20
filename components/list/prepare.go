package list

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"maps"
	"math"
	"reflect"
	"slices"
	"strings"
)

func finite(n float64) bool {
	return !math.IsNaN(n) && !math.IsInf(n, 0) && math.Abs(n) <= 9007199254740991
}
func cloneLoading(raw any) any {
	switch p := raw.(type) {
	case spin.Props:
		p.Attrs = maps.Clone(p.Attrs)
		p.Events = slices.Clone(p.Events)
		p.Style = maps.Clone(p.Style)
		p.ClassNames = maps.Clone(p.ClassNames)
		p.Styles = cloneStyles(p.Styles)
		p.IndicatorAttrs = maps.Clone(p.IndicatorAttrs)
		p.IndicatorStyle = maps.Clone(p.IndicatorStyle)
		return p
	case *spin.Props:
		if p == nil {
			return (*spin.Props)(nil)
		}
		v := cloneLoading(*p).(spin.Props)
		return &v
	default:
		return raw
	}
}
func cloneProps[T any](p Props[T]) Props[T] {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Style = maps.Clone(p.Style)
	p.DataSource = slices.Clone(p.DataSource)
	p.Loading = cloneLoading(p.Loading)
	if p.Locale != nil {
		v := *p.Locale
		p.Locale = &v
	}
	if p.Grid != nil {
		v := *p.Grid
		p.Grid = &v
	}
	if p.Pagination != nil {
		v := *p.Pagination
		v.Props = pagination.CloneProps(v.Props)
		p.Pagination = &v
	}
	return p
}
func loading(raw any) (spin.Props, bool, error) {
	var out spin.Props
	switch v := raw.(type) {
	case nil:
		out.Spinning = option.Some(false)
	case bool:
		out.Spinning = option.Some(v)
	case spin.Props:
		out = v
	case *spin.Props:
		if v == nil {
			out.Spinning = option.Some(false)
		} else {
			out = *v
		}
	default:
		return out, false, fmt.Errorf("list: Loading requires bool or spin.Props")
	}
	if out.Spinning.IsNull() {
		return out, false, fmt.Errorf("list: null spinning")
	}
	return out, out.Spinning.Or(false), nil
}
func gridColumns(p *GridConfig) (map[string]float64, error) {
	out := map[string]float64{}
	if p == nil {
		return out, nil
	}
	if !finite(p.Column) {
		return nil, fmt.Errorf("list: nonfinite grid column")
	}
	out["column"] = p.Column
	for k, v := range map[string]option.Value[float64]{"xs": p.XS, "sm": p.SM, "md": p.MD, "lg": p.LG, "xl": p.XL, "xxl": p.XXL, "xxxl": p.XXXL} {
		if v.IsNull() {
			return nil, fmt.Errorf("list: null grid column")
		}
		if f, ok := v.Get(); ok {
			if !finite(f) {
				return nil, fmt.Errorf("list: nonfinite grid column")
			}
			out[k] = f
		}
	}
	return out, nil
}
func queries(token map[string]any) (map[string]string, error) {
	if err := gridcontext.ValidateBreakpoints(token); err != nil {
		return nil, err
	}
	out := map[string]string{}
	for _, point := range gridcontext.Points() {
		name, kind := "screen"+strings.ToUpper(point), "min"
		if point == "xs" {
			name, kind = "screenXSMax", "max"
		}
		n, _, err := semanticstyles.Scalar(token[name], "px")
		if err != nil {
			return nil, err
		}
		out[point] = "(" + kind + "-width: " + n + ")"
	}
	return out, nil
}

// Reserve the same grid columns that screenPoint will select when the
// browser starts. A missing breakpoint resets to Column, not the previous one.
func initialGridCSS(id string, columns map[string]float64, media map[string]string) string {
	if len(columns) < 2 {
		return ""
	}
	var sheet strings.Builder
	selector := `:root:not([data-antgo-ready]) [data-antgo-list-column][data-antgo-list-owner="` + semanticstyles.Quote(id) + `"]`
	for _, point := range gridcontext.Points() {
		count := columns[point]
		if count == 0 {
			count = columns["column"]
		}
		width, limit := "auto", "none"
		if count > 0 {
			width = fmt.Sprintf("%g%%", 100/count)
			limit = width
		}
		fmt.Fprintf(&sheet, "@media %s{%s{width:%s!important;max-width:%s!important}}", media[point], selector, width, limit)
	}
	return sheet.String()
}

func keyOf[T any](source any, item T, index int) (key.Value, error) {
	if fn, ok := source.(func(T) key.Value); ok {
		if fn == nil {
			return key.Value{}, fmt.Errorf("list: nil RowKey function")
		}
		result := fn(item)
		if result.IsSet() {
			return result, nil
		}
		return key.String(fmt.Sprintf("list-item-%d", index)), nil
	}
	name := "key"
	if source != nil {
		var ok bool
		name, ok = source.(string)
		if !ok {
			return key.Value{}, fmt.Errorf("list: RowKey requires a field name or func(T) key.Value")
		}
		if name == "" {
			name = "key"
		}
	}
	v := reflect.ValueOf(item)
	for v.IsValid() && (v.Kind() == reflect.Pointer || v.Kind() == reflect.Interface) {
		if v.IsNil() {
			break
		}
		v = v.Elem()
	}
	var raw any
	if v.IsValid() && v.Kind() == reflect.Map && v.Type().Key().Kind() == reflect.String {
		found := v.MapIndex(reflect.ValueOf(name).Convert(v.Type().Key()))
		if found.IsValid() {
			raw = found.Interface()
		}
	}
	if v.IsValid() && v.Kind() == reflect.Struct {
		for i := 0; i < v.NumField(); i++ {
			f := v.Type().Field(i)
			field := strings.Split(f.Tag.Get("json"), ",")[0]
			if field == "" {
				field = f.Name
			}
			if field == name && v.Field(i).CanInterface() {
				raw = v.Field(i).Interface()
				break
			}
		}
	}
	if raw == nil {
		return key.String(fmt.Sprintf("list-item-%d", index)), nil
	}
	bytes, err := json.Marshal(raw)
	if err != nil {
		return key.Value{}, fmt.Errorf("list: row key: %w", err)
	}
	var n any
	dec := json.NewDecoder(strings.NewReader(string(bytes)))
	dec.UseNumber()
	if err = dec.Decode(&n); err != nil {
		return key.Value{}, err
	}
	switch v := n.(type) {
	case nil:
		return key.String(fmt.Sprintf("list-item-%d", index)), nil
	case string:
		return key.String(v), nil
	case json.Number:
		f, err := v.Float64()
		if err != nil || !finite(f) {
			return key.Value{}, fmt.Errorf("list: unsafe numeric row key")
		}
		return key.String(themeengine.NumberString(f)), nil
	default:
		return key.Value{}, fmt.Errorf("list: row key must be string or number")
	}
}
func binding(ctx context.Context, p option.Value[float64], b interface {
	IsSet() bool
	Source(context.Context) (json.RawMessage, float64, error)
}) (*float64, *protocol.ValueBinding, error) {
	if p.IsNull() {
		return nil, nil, fmt.Errorf("list: null pagination number")
	}
	if b.IsSet() {
		if p.IsSet() {
			return nil, nil, fmt.Errorf("list: pagination value and binding are exclusive")
		}
		raw, v, err := b.Source(ctx)
		if err != nil {
			return nil, nil, err
		}
		if !finite(v) {
			return nil, nil, fmt.Errorf("list: nonfinite pagination value")
		}
		wire, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		return &v, &wire, err
	}
	if n, ok := p.Get(); ok {
		if !finite(n) {
			return nil, nil, fmt.Errorf("list: nonfinite pagination value")
		}
		return &n, nil, nil
	}
	return nil, nil, nil
}
