package image

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"math"
	"reflect"
	"strings"
)

func finite(n float64) bool {
	return !math.IsNaN(n) && !math.IsInf(n, 0)
}
func dimension(v any) (protocol.ComputedValue, string, error) {
	if v == nil {
		return protocol.ComputedValue{Kind: "undefined"}, "", nil
	}
	if s, ok := v.(string); ok {
		raw, _ := json.Marshal(s)
		return protocol.ComputedValue{Kind: "string", Scalar: raw}, s, nil
	}
	r := reflect.ValueOf(v)
	var n float64
	switch r.Kind() {
	case reflect.Float32, reflect.Float64:
		n = r.Float()
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n = float64(r.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		n = float64(r.Uint())
	default:
		return protocol.ComputedValue{}, "", fmt.Errorf("image: dimension must be string or finite number")
	}
	if !finite(n) {
		return protocol.ComputedValue{}, "", fmt.Errorf("image: nonfinite dimension")
	}
	s := themeengine.NumberString(n)
	return protocol.ComputedValue{Kind: "number", Number: &s}, s + "px", nil
}
func url(v string) error { _, err := contents.ImageURLProfile(v, true); return err }
func pointer(v option.Value[string]) *string {
	if x, ok := v.Get(); ok {
		return &x
	}
	return nil
}
func inheritCloseIcon(local content.Node, defaults *config.ImageConfig) content.Node {
	if local.IsSet() && local.Kind() != "null" {
		return local
	}
	if defaults.Preview != nil {
		return defaults.Preview.CloseIcon
	}
	return content.Node{}
}
func resolve[T any](ctx context.Context, v option.Value[T], b state.Binding[T], zero T) (T, bool, *protocol.ValueBinding, *protocol.Codec, error) {
	if b.IsSet() && v.IsSet() {
		return zero, false, nil, nil, fmt.Errorf("image: controlled value and Bind are mutually exclusive")
	}
	if v.IsNull() {
		return zero, true, nil, nil, nil
	}
	if b.IsSet() {
		raw, initial, err := b.Source(ctx)
		if err != nil {
			return zero, false, nil, nil, err
		}
		wire, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		if err != nil {
			return zero, false, nil, nil, err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return zero, false, nil, nil, err
		}
		model, err := scope.Model(wire.Model)
		if err != nil {
			return zero, false, nil, nil, err
		}
		data, err := codec.Data(model.Codec, model.Initial)
		if err != nil {
			return zero, false, nil, nil, err
		}
		path := make([]any, len(wire.Path))
		for i, part := range wire.Path {
			if err = json.Unmarshal(part, &path[i]); err != nil {
				return zero, false, nil, nil, err
			}
		}
		shape, _, _, err := codec.At(model.Codec, data, path)
		return initial, true, &wire, &shape, err
	}
	return v.Or(zero), v.IsSet(), nil, nil, nil
}
func preview(raw any) (Preview, bool, error) {
	switch v := raw.(type) {
	case nil:
		return Preview{}, true, nil
	case bool:
		return Preview{}, v, nil
	case Preview:
		return clonePreview(v), true, nil
	default:
		return Preview{}, false, fmt.Errorf("image: Preview must be bool or image.Preview")
	}
}
func groupPreview(raw any) (GroupPreview, error) {
	switch v := raw.(type) {
	case nil, bool:
		return GroupPreview{}, nil
	case GroupPreview:
		v.Preview = clonePreview(v.Preview)
		return v, nil
	default:
		return GroupPreview{}, fmt.Errorf("image: group Preview must be bool or image.GroupPreview")
	}
}
func cover(raw any) (bool, string, content.Node, error) {
	switch v := raw.(type) {
	case nil:
		return true, "center", content.Node{}, nil
	case bool:
		return v, "center", content.Node{}, nil
	case content.Node:
		return !(v.Kind() == "bool" && !v.BoolValue()), "center", v, nil
	case Cover:
		if v.Placement == "" {
			v.Placement = "center"
		}
		if v.Placement != "top" && v.Placement != "center" && v.Placement != "bottom" {
			return false, "", content.Node{}, fmt.Errorf("image: invalid cover placement")
		}
		return true, v.Placement, v.Node, nil
	default:
		return false, "", content.Node{}, fmt.Errorf("image: invalid cover")
	}
}
func mask(raw any, inherited any) (enabled, blur, closable bool, err error) {
	enabled, blur, closable = true, false, true
	apply := func(raw any) error {
		switch v := raw.(type) {
		case nil:
		case bool:
			enabled = v
		case Mask:
			enabled = v.Enabled.Or(enabled)
			blur = v.Blur.Or(blur)
			closable = v.Closable.Or(closable)
		case config.DrawerMaskConfig:
			enabled = v.Enabled.Or(enabled)
			blur = v.Blur.Or(blur)
			closable = v.Closable.Or(closable)
		case content.Node: // 旧 mask React element 由 cover 调用方处理。
		default:
			return fmt.Errorf("image: invalid mask")
		}
		return nil
	}
	if err = apply(inherited); err == nil {
		err = apply(raw)
	}
	return
}
func target(raw any, inherited string) (bool, *string, error) {
	if raw == nil {
		if inherited == "" {
			return false, nil, nil
		}
		quoted, _ := json.Marshal(inherited)
		s := "[id=" + string(quoted) + "]"
		return false, &s, nil
	}
	if v, ok := raw.(bool); ok {
		if !v {
			return true, nil, nil
		}
		return false, nil, fmt.Errorf("image: GetContainer true is unsupported")
	}
	if v, ok := raw.(string); ok {
		if strings.TrimSpace(v) == "" {
			return false, nil, fmt.Errorf("image: empty container selector")
		}
		return false, &v, nil
	}
	if v, ok := raw.(interface{ ID() string }); ok {
		if v.ID() == "" {
			return false, nil, fmt.Errorf("image: container must be an Element")
		}
		q, _ := json.Marshal(v.ID())
		s := "[id=" + string(q) + "]"
		return false, &s, nil
	}
	return false, nil, fmt.Errorf("image: GetContainer requires selector, false or Element")
}
func attrs(item GroupItem) []protocol.ImageAttribute {
	out := []protocol.ImageAttribute{}
	add := func(name string, v option.Value[string]) {
		if x, ok := v.Get(); ok {
			raw, _ := json.Marshal(x)
			out = append(out, protocol.ImageAttribute{Name: name, Value: raw})
		}
	}
	add("alt", item.Alt)
	add("crossOrigin", item.CrossOrigin)
	add("decoding", item.Decoding)
	add("loading", item.Loading)
	add("referrerPolicy", item.ReferrerPolicy)
	add("sizes", item.Sizes)
	add("srcSet", item.SrcSet)
	add("useMap", item.UseMap)
	add("fetchPriority", item.FetchPriority)
	if x, ok := item.Draggable.Get(); ok {
		raw, _ := json.Marshal(x)
		out = append(out, protocol.ImageAttribute{Name: "draggable", Value: raw})
	}
	return out
}
func source(p Props) GroupItem {
	return GroupItem{Src: p.Src, Alt: p.Alt, CrossOrigin: p.CrossOrigin, Decoding: p.Decoding, Loading: p.Loading, ReferrerPolicy: p.ReferrerPolicy, Sizes: p.Sizes, SrcSet: p.SrcSet, UseMap: p.UseMap, FetchPriority: p.FetchPriority, Draggable: p.Draggable}
}
