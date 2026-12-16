// Package avatarcontext carries finite Avatar.Group declarations across Regions.
package avatarcontext

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"math"
	"reflect"
	"slices"
)

type marker struct{}

func Clone(p *protocol.AvatarContext) *protocol.AvatarContext {
	if p == nil {
		return nil
	}
	v := *p
	v.Size = CloneSize(p.Size)
	return &v
}
func CloneSize(p *protocol.AvatarSize) *protocol.AvatarSize {
	if p == nil {
		return nil
	}
	v := *p
	if p.Values != nil {
		v.Values = map[string]float64{}
		for k, n := range p.Values {
			v.Values[k] = n
		}
	}
	if p.Number != nil {
		n := *p.Number
		v.Number = &n
	}
	if p.Preset != nil {
		n := *p.Preset
		v.Preset = &n
	}
	return &v
}
func With(ctx context.Context, p *protocol.AvatarContext) context.Context {
	return context.WithValue(ctx, marker{}, Clone(p))
}
func Current(ctx context.Context) *protocol.AvatarContext {
	p, _ := ctx.Value(marker{}).(*protocol.AvatarContext)
	return Clone(p)
}
func Safe(n float64) bool {
	return !math.IsNaN(n) && !math.IsInf(n, 0) && math.Abs(n) <= 9007199254740991
}
func ValidateSize(p *protocol.AvatarSize) error {
	if p == nil {
		return nil
	}
	switch p.Kind {
	case "preset":
		if p.Preset == nil || p.Number != nil || p.Values != nil || !slices.Contains([]string{"small", "medium", "middle", "large", "default"}, *p.Preset) {
			return fmt.Errorf("avatar: invalid preset size")
		}
	case "number":
		if p.Number == nil || !Safe(*p.Number) || p.Preset != nil || p.Values != nil {
			return fmt.Errorf("avatar: invalid numeric size")
		}
	case "responsive":
		if p.Number != nil || p.Preset != nil {
			return fmt.Errorf("avatar: invalid responsive size")
		}
		for k, n := range p.Values {
			if k == "" || !Safe(n) {
				return fmt.Errorf("avatar: invalid responsive size entry")
			}
		}
	default:
		return fmt.Errorf("avatar: invalid size kind")
	}
	return nil
}
func Validate(p *protocol.AvatarContext) error {
	if p == nil {
		return nil
	}
	if p.Owner == "" || !slices.Contains([]string{"", "circle", "square"}, p.Shape) {
		return fmt.Errorf("avatar: invalid Group context")
	}
	return ValidateSize(p.Size)
}
func Size(value any) (*protocol.AvatarSize, error) {
	if value == nil {
		return nil, nil
	}
	v := reflect.ValueOf(value)
	switch v.Kind() {
	case reflect.String:
		s := v.String()
		p := &protocol.AvatarSize{Kind: "preset", Preset: &s}
		return p, ValidateSize(p)
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n := float64(v.Int())
		p := &protocol.AvatarSize{Kind: "number", Number: &n}
		return p, ValidateSize(p)
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		n := float64(v.Uint())
		p := &protocol.AvatarSize{Kind: "number", Number: &n}
		return p, ValidateSize(p)
	case reflect.Float32, reflect.Float64:
		n := v.Float()
		p := &protocol.AvatarSize{Kind: "number", Number: &n}
		return p, ValidateSize(p)
	case reflect.Map:
		p := &protocol.AvatarSize{Kind: "responsive", Values: map[string]float64{}}
		if v.Type().Key().Kind() != reflect.String {
			return nil, fmt.Errorf("avatar: responsive keys must be breakpoints")
		}
		iter := v.MapRange()
		for iter.Next() {
			item := iter.Value()
			if item.Kind() == reflect.Interface {
				item = item.Elem()
			}
			if !item.IsValid() {
				return nil, fmt.Errorf("avatar: null responsive dimension")
			}
			var n float64
			switch item.Kind() {
			case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
				n = float64(item.Int())
			case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
				n = float64(item.Uint())
			case reflect.Float32, reflect.Float64:
				n = item.Float()
			default:
				return nil, fmt.Errorf("avatar: responsive dimension must be number")
			}
			p.Values[iter.Key().String()] = n
		}
		return p, ValidateSize(p)
	}
	return nil, fmt.Errorf("avatar: size requires preset, number or breakpoint map")
}
func TruthySize(p *protocol.AvatarSize) bool {
	return p != nil && (p.Kind != "number" || *p.Number != 0)
}
