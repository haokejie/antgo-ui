package pagination

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"maps"
	"math"
	"slices"
	"strconv"
)

// CloneProps freezes caller-owned maps and slices through Pagination's canonical clone.
func CloneProps(p Props) Props { return clone(p) }

func clone(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.PageSizeOptions = slices.Clone(p.PageSizeOptions)
	p.Locale = maps.Clone(p.Locale)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Style = maps.Clone(p.Style)
	if v, ok := p.Simple.(*SimpleConfig); ok && v != nil {
		copy := *v
		p.Simple = &copy
	}
	if v, ok := p.ShowQuickJumper.(*QuickJumperConfig); ok && v != nil {
		copy := *v
		p.ShowQuickJumper = &copy
	}
	switch v := p.ShowSizeChanger.(type) {
	case SizeChangerConfig:
		v.SelectProps = selectbox.CloneProps(v.SelectProps)
		p.ShowSizeChanger = v
	case *SizeChangerConfig:
		if v != nil {
			copy := *v
			copy.SelectProps = selectbox.CloneProps(v.SelectProps)
			p.ShowSizeChanger = &copy
		}
	}
	return p
}
func finite(number float64) bool {
	return !math.IsNaN(number) && !math.IsInf(number, 0) && math.Abs(number) <= 9007199254740991
}
func number(value option.Value[float64], fallback float64) (any, error) {
	if value.IsNull() {
		return nil, nil
	}
	v := value.Or(fallback)
	if !finite(v) {
		return nil, fmt.Errorf("pagination: finite safe numbers required")
	}
	return v, nil
}
func wireNumber(value any) (protocol.ComputedValue, error) {
	if value == nil {
		return protocol.ComputedValue{Kind: "null"}, nil
	}
	n, ok := value.(float64)
	if !ok || !finite(n) {
		return protocol.ComputedValue{}, fmt.Errorf("pagination: invalid numeric source")
	}
	text := strconv.FormatFloat(n, 'g', -1, 64)
	if n == 0 && math.Signbit(n) {
		text = "-0"
	}
	return protocol.ComputedValue{Kind: "number", Number: &text}, nil
}
func source(ctx context.Context, explicit, defaultValue option.Value[float64], bind state.Binding[float64], fallback float64) (any, bool, *protocol.ValueBinding, *protocol.Codec, error) {
	if bind.IsSet() && explicit.IsSet() {
		return nil, false, nil, nil, fmt.Errorf("pagination: value and Bind are exclusive")
	}
	if bind.IsSet() {
		raw, v, err := bind.Source(ctx)
		if err != nil {
			return nil, false, nil, nil, err
		}
		if !finite(v) {
			return nil, false, nil, nil, fmt.Errorf("pagination: finite bound value required")
		}
		binding, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		if err != nil {
			return nil, false, nil, nil, err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return nil, false, nil, nil, err
		}
		model, err := scope.Model(binding.Model)
		if err != nil {
			return nil, false, nil, nil, err
		}
		data, err := codec.Data(model.Codec, model.Initial)
		if err != nil {
			return nil, false, nil, nil, err
		}
		path := make([]any, len(binding.Path))
		for i, part := range binding.Path {
			if err = json.Unmarshal(part, &path[i]); err != nil {
				return nil, false, nil, nil, err
			}
		}
		shape, _, present, err := codec.At(model.Codec, data, path)
		if err != nil {
			return nil, false, nil, nil, err
		}
		if !present || shape.Kind != "number" || shape.Nullable != nil && *shape.Nullable {
			return nil, false, nil, nil, fmt.Errorf("pagination: Bind requires present non-null number")
		}
		return v, true, &binding, &shape, nil
	}
	if explicit.IsSet() {
		v, err := number(explicit, fallback)
		return v, true, nil, nil, err
	}
	v, err := number(defaultValue, fallback)
	return v, false, nil, nil, err
}
func simple(raw any) (enabled, readOnly bool, err error) {
	switch v := raw.(type) {
	case nil:
		return
	case bool:
		return v, !v, nil
	case SimpleConfig:
		return true, v.ReadOnly.Or(false), nil
	case *SimpleConfig:
		if v != nil {
			return true, v.ReadOnly.Or(false), nil
		}
		return
	default:
		err = fmt.Errorf("pagination: Simple requires bool or SimpleConfig")
		return
	}
}
func quick(raw any) (enabled bool, button content.Node, err error) {
	switch v := raw.(type) {
	case nil:
		return
	case bool:
		return v, button, nil
	case QuickJumperConfig:
		return true, v.GoButton, v.GoButton.Validate()
	case *QuickJumperConfig:
		if v != nil {
			return true, v.GoButton, v.GoButton.Validate()
		}
		return
	default:
		err = fmt.Errorf("pagination: ShowQuickJumper requires bool or QuickJumperConfig")
		return
	}
}
