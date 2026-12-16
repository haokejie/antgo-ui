package masonry

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"math"
	"reflect"
	"slices"
	"strconv"
	"strings"
)

var points = gridcontext.Keys()
var parts = []string{"root", "item"}

func finite(n float64) bool {
	return !math.IsNaN(n) && !math.IsInf(n, 0) && math.Abs(n) <= 9007199254740991
}
func cloneInput(raw any) any {
	if raw == nil {
		return nil
	}
	v := reflect.ValueOf(raw)
	cloneMap := func(v reflect.Value) reflect.Value {
		copy := reflect.MakeMapWithSize(v.Type(), v.Len())
		for it := v.MapRange(); it.Next(); {
			copy.SetMapIndex(it.Key(), it.Value())
		}
		return copy
	}
	if v.Kind() == reflect.Map && !v.IsNil() {
		return cloneMap(v).Interface()
	}
	if v.Kind() == reflect.Array || v.Kind() == reflect.Slice {
		if v.Kind() == reflect.Slice && v.IsNil() {
			return raw
		}
		copy := reflect.New(v.Type()).Elem()
		if v.Kind() == reflect.Slice {
			copy = reflect.MakeSlice(v.Type(), v.Len(), v.Len())
		}
		for i := 0; i < v.Len(); i++ {
			value := v.Index(i)
			if value.Kind() == reflect.Interface && !value.IsNil() {
				inner := value.Elem()
				if inner.Kind() == reflect.Map && !inner.IsNil() {
					value = cloneMap(inner)
				}
			}
			copy.Index(i).Set(value)
		}
		return copy.Interface()
	}
	return raw
}
func cloneProps[T any](p Props[T]) Props[T] {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Items = slices.Clone(p.Items)
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Columns = cloneInput(p.Columns)
	p.Gutter = cloneInput(p.Gutter)
	return p
}
func numeric(raw any) (any, error) {
	if raw == nil {
		return nil, nil
	}
	v := reflect.ValueOf(raw)
	var n float64
	switch v.Kind() {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n = float64(v.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		n = float64(v.Uint())
	case reflect.Float32, reflect.Float64:
		n = v.Float()
	default:
		return nil, fmt.Errorf("masonry: number required")
	}
	if !finite(n) {
		return nil, fmt.Errorf("masonry: finite safe number required")
	}
	return n, nil
}
func responsive(raw any, stringsAllowed bool) (any, error) {
	if raw == nil {
		return nil, nil
	}
	v := reflect.ValueOf(raw)
	if stringsAllowed && v.Kind() == reflect.String {
		return v.String(), nil
	}
	if v.Kind() == reflect.Map {
		if v.IsNil() {
			return nil, nil
		}
		if v.Type().Key().Kind() != reflect.String {
			return nil, fmt.Errorf("masonry: breakpoint map needs string keys")
		}
		out := map[string]any{}
		for it := v.MapRange(); it.Next(); {
			name := it.Key().String()
			if !slices.Contains(gridcontext.Points(), name) {
				return nil, fmt.Errorf("masonry: unknown breakpoint %q", name)
			}
			value := it.Value().Interface()
			var result any
			var err error
			if stringsAllowed && value != nil && reflect.ValueOf(value).Kind() == reflect.String {
				result = reflect.ValueOf(value).String()
			} else {
				result, err = numeric(value)
			}
			if err != nil {
				return nil, err
			}
			out[name] = result
		}
		return out, nil
	}
	return numeric(raw)
}
func inputs(columns, gutter any) (any, any, error) {
	c, err := responsive(columns, false)
	if err != nil {
		return nil, nil, err
	}
	if gutter == nil {
		return c, 0, nil
	}
	v := reflect.ValueOf(gutter)
	if v.Kind() == reflect.Array || v.Kind() == reflect.Slice {
		if v.Kind() == reflect.Slice && v.IsNil() {
			return c, nil, nil
		}
		if v.Len() > 2 {
			return nil, nil, fmt.Errorf("masonry: gutter pair has at most two entries")
		}
		out := make([]any, v.Len())
		for i := 0; i < v.Len(); i++ {
			out[i], err = responsive(v.Index(i).Interface(), true)
			if err != nil {
				return nil, nil, err
			}
		}
		return c, out, nil
	}
	g, err := responsive(gutter, true)
	return c, g, err
}
func rawKey(k key.Value, index int) (any, error) {
	if !k.IsSet() {
		return index, nil
	}
	var pair []string
	if err := json.Unmarshal([]byte(k.Canonical()), &pair); err != nil || len(pair) != 2 {
		return nil, fmt.Errorf("masonry: invalid key")
	}
	if pair[0] == "string" {
		return pair[1], nil
	}
	n, err := strconv.ParseFloat(pair[1], 64)
	if err != nil || !finite(n) {
		return nil, fmt.Errorf("masonry: unsafe numeric key")
	}
	return n, nil
}
func contentJSON(n content.Node, owner string, key any) (any, error) {
	if err := n.Validate(); err != nil {
		return nil, err
	}
	switch n.Kind() {
	case "null":
		return nil, nil
	case "text":
		return n.TextValue(), nil
	case "number":
		return n.NumberValue(), nil
	case "bool":
		return n.BoolValue(), nil
	case "view", "ref", "builtin":
		return map[string]any{"kind": "element", "owner": owner, "key": key, "part": "children"}, nil
	}
	return nil, fmt.Errorf("masonry: undefined content has no record field")
}
func prepareItems[T any](ctx context.Context, p Props[T], id string) ([]map[string]any, []protocol.ComputedValue, error) {
	raw := []map[string]any{}
	keys := []any{}
	seen := map[string]bool{}
	for i, item := range p.Items {
		k, err := rawKey(item.Key, i)
		if err != nil {
			return nil, nil, err
		}
		word := fmt.Sprint(k)
		if n, ok := k.(float64); ok {
			word = themeengine.NumberString(n)
		}
		if seen[word] {
			return nil, nil, fmt.Errorf("masonry: duplicate CSSMotion key")
		}
		seen[word] = true
		record := map[string]any{"data": item.Data}
		if item.Key.IsSet() {
			record["key"] = k
		}
		if item.Column.IsSet() {
			if item.Column.IsNull() {
				record["column"] = nil
			} else {
				n := item.Column.Or(0)
				if !finite(n) {
					return nil, nil, fmt.Errorf("masonry: nonfinite item column")
				}
				record["column"] = n
			}
		}
		if item.Height.IsSet() {
			if item.Height.IsNull() {
				record["height"] = nil
			} else {
				n := item.Height.Or(0)
				if !finite(n) {
					return nil, nil, fmt.Errorf("masonry: nonfinite item height")
				}
				record["height"] = n
			}
		}
		if item.Children.IsSet() {
			v, e := contentJSON(item.Children, id, k)
			if e != nil {
				return nil, nil, e
			}
			record["children"] = v
		}
		raw = append(raw, record)
		keys = append(keys, k)
	}
	var records, keyValues []protocol.ComputedValue
	if err := run(ctx, "encodeData", raw, &records); err != nil {
		return nil, nil, err
	}
	if err := run(ctx, "encodeData", keys, &keyValues); err != nil {
		return nil, nil, err
	}
	out := []map[string]any{}
	for i, item := range p.Items {
		out = append(out, map[string]any{"key": keyValues[i], "data": records[i], "render": item.Children.IsNullish() && p.ItemRender != nil})
	}
	return out, keyValues, nil
}
func semanticState[T any](ctx context.Context, p Props[T], defaults *semantic.Config, point string) (protocol.SemanticState, error) {
	provider, local := semantic.Slots{}, semantic.Slots{}
	var err error
	if defaults.Resolve.IsSet() {
		provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(p)})
		if err != nil {
			return protocol.SemanticState{}, err
		}
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(p)}))
	}
	for _, s := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err = semanticstyles.ValidateSlots(s, parts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	states := protocol.SemanticState{Key: point, ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: []protocol.SemanticStyle{}}
	for _, part := range parts {
		layers := []semantic.Style{defaults.Styles[part], provider.Styles[part]}
		if part == "root" {
			layers = append(layers, defaults.Style)
		}
		layers = append(layers, p.Styles[part], local.Styles[part])
		if part == "root" {
			layers = append(layers, p.Style)
		}
		states.Styles = append(states.Styles, semanticstyles.OrderedStyle(part, layers...))
	}
	return states, nil
}
func queries(token map[string]any) (map[string]string, error) {
	if err := gridcontext.ValidateBreakpoints(token); err != nil {
		return nil, err
	}
	out := map[string]string{}
	for _, p := range gridcontext.Points() {
		name, kind := "screen"+strings.ToUpper(p), "min"
		if p == "xs" {
			name, kind = "screenXSMax", "max"
		}
		value, _, err := semanticstyles.Scalar(token[name], "px")
		if err != nil {
			return nil, err
		}
		out[p] = "(" + kind + "-width: " + value + ")"
	}
	return out, nil
}
