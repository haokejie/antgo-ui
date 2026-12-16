package selectbox

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"reflect"
	"slices"
)

var selectSemanticParts = []string{
	"root", "prefix", "suffix", "input", "placeholder", "content", "item",
	"itemContent", "itemRemove", "clear", "popup.root", "popup.list", "popup.listItem",
}

var autoCompleteSemanticParts = []string{
	"root", "prefix", "input", "placeholder", "content", "clear", "popup.root", "popup.list", "popup.listItem",
}

// selectSemantics prepares only the finite states selected by the caller. The
// provider/local order follows the pinned Ant Design Select semantic merging;
// each ordinary root Style follows that layer's resolved semantic declarations.
func selectSemantics[T any](ctx context.Context, props Props[T], defaults *semantic.Config, local semantic.Resolver, baseDisabled, conditional, initialDisabled bool, variant config.Variant, variants []config.Variant, status string, statuses []string) ([]protocol.SemanticState, protocol.SemanticState, error) {
	base := semantic.Config{}
	if defaults != nil {
		base = *defaults
	}
	for _, layer := range []semantic.Slots{
		{ClassNames: base.ClassNames, Styles: base.Styles},
		{ClassNames: props.ClassNames, Styles: props.Styles},
		{Styles: semantic.Styles{"root": base.Style}},
		{Styles: semantic.Styles{"root": props.Style}},
	} {
		if err := semanticstyles.ValidateSlots(layer, selectSemanticParts...); err != nil {
			return nil, protocol.SemanticState{}, err
		}
	}
	registry := semanticstyles.Registry(ctx)
	if base.Resolve.IsSet() {
		if err := registry.Validate(base.Resolve, "Select"); err != nil {
			return nil, protocol.SemanticState{}, err
		}
	}
	disabledStates := []bool{baseDisabled}
	if !baseDisabled && conditional {
		disabledStates = []bool{false, true}
	}
	var comboRoot, comboInput semantic.ClassNames
	if props.combobox {
		comboRoot = semantic.ClassNames{"root": props.comboRootClass}
		comboInput = semantic.ClassNames{"root": props.comboInputClass}
	}
	states := []protocol.SemanticState{}
	selected := protocol.SemanticState{}
	for _, disabled := range disabledStates {
		for _, currentVariant := range variants {
			for _, currentStatus := range statuses {
				info := props
				info.Disabled = option.Some(disabled)
				info.Variant, info.Status = currentVariant, currentStatus
				provider, resolved := semantic.Slots{}, semantic.Slots{}
				if base.Resolve.IsSet() {
					var err error
					provider, err = registry.Resolve(base.Resolve, semantic.Info{Props: cloneSelectSemanticProps(info)})
					if err != nil {
						return nil, selected, err
					}
				}
				if local != nil {
					resolved = semantic.Clone(local(semantic.Info{Props: cloneSelectSemanticProps(info)}))
				}
				if err := semanticstyles.ValidateSlots(provider, selectSemanticParts...); err != nil {
					return nil, selected, err
				}
				localParts := selectSemanticParts
				if props.combobox {
					localParts = autoCompleteSemanticParts
				}
				if err := semanticstyles.ValidateSlots(resolved, localParts...); err != nil {
					return nil, selected, err
				}
				styles := make([]protocol.SemanticStyle, 0, len(selectSemanticParts))
				for _, part := range selectSemanticParts {
					layers := []semantic.Style{base.Styles[part], provider.Styles[part]}
					if part == "root" {
						layers = append(layers, base.Style)
					}
					layers = append(layers, props.Styles[part], resolved.Styles[part])
					if part == "root" {
						layers = append(layers, props.Style)
					}
					styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
				}
				state := protocol.SemanticState{
					Key:        fmt.Sprintf("%t:%s:%s", disabled, currentVariant, currentStatus),
					ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, comboRoot, props.ClassNames, resolved.ClassNames, comboInput),
					Styles:     styles,
				}
				states = append(states, state)
				if disabled == (baseDisabled || initialDisabled) && currentVariant == variant && currentStatus == status {
					selected = state
				}
			}
		}
	}
	if selected.Key == "" {
		return nil, selected, fmt.Errorf("selectbox: missing finite semantic selection")
	}
	return states, selected, semanticstyles.Validate(states, selectSemanticParts...)
}

func cloneSelectSemanticProps[T any](p Props[T]) Props[T] {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Style, p.PopupStyle = maps.Clone(p.Style), maps.Clone(p.PopupStyle)
	if p.Styles != nil {
		styles := make(semantic.Styles, len(p.Styles))
		for part, style := range p.Styles {
			styles[part] = maps.Clone(style)
		}
		p.Styles = styles
	}
	p.ShowSearch = configuration.CloneSelectSearch(p.ShowSearch)
	p.Options = cloneOptions(p.Options)
	p.TokenSeparators = cloneTokenSeparators(p.TokenSeparators)
	p.OptionFilterProp = slices.Clone(p.OptionFilterProp)
	if clear, ok := p.AllowClear.(*ClearOptions); ok && clear != nil {
		copy := *clear
		p.AllowClear = &copy
	}
	p.Value = cloneSelectSemanticValue(p.Value)
	p.DefaultValue = cloneSelectSemanticValue(p.DefaultValue)
	return p
}

func cloneSelectSemanticValue[T any](value option.Value[T]) option.Value[T] {
	data, ok := value.Get()
	if !ok {
		return value
	}
	v := reflect.ValueOf(data)
	if !v.IsValid() {
		return value
	}
	return option.Some(cloneSelectSemanticData(v).Interface().(T))
}

// Value/DefaultValue have already passed the component's JSON codec. Clone that
// acyclic data without a JSON round trip, preserving the caller's Go types.
// Descriptive handles/functions remain opaque; they are not component instances.
func cloneSelectSemanticData(v reflect.Value) reflect.Value {
	switch v.Kind() {
	case reflect.Interface, reflect.Pointer:
		if v.IsNil() {
			return v
		}
		copy := reflect.New(v.Type()).Elem()
		if v.Kind() == reflect.Pointer {
			copy.Set(reflect.New(v.Type().Elem()))
			copy.Elem().Set(cloneSelectSemanticData(v.Elem()))
		} else {
			copy.Set(cloneSelectSemanticData(v.Elem()))
		}
		return copy
	case reflect.Map:
		if v.IsNil() {
			return v
		}
		copy := reflect.MakeMapWithSize(v.Type(), v.Len())
		for _, key := range v.MapKeys() {
			copy.SetMapIndex(key, cloneSelectSemanticData(v.MapIndex(key)))
		}
		return copy
	case reflect.Slice, reflect.Array:
		if v.Kind() == reflect.Slice && v.IsNil() {
			return v
		}
		var copy reflect.Value
		if v.Kind() == reflect.Slice {
			copy = reflect.MakeSlice(v.Type(), v.Len(), v.Len())
		} else {
			copy = reflect.New(v.Type()).Elem()
		}
		for i := 0; i < v.Len(); i++ {
			copy.Index(i).Set(cloneSelectSemanticData(v.Index(i)))
		}
		return copy
	case reflect.Struct:
		copy := reflect.New(v.Type()).Elem()
		copy.Set(v)
		for i := 0; i < v.NumField(); i++ {
			if v.Type().Field(i).IsExported() {
				copy.Field(i).Set(cloneSelectSemanticData(v.Field(i)))
			}
		}
		return copy
	default:
		return v
	}
}
