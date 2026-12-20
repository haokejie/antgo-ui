// Package gridcontext carries Row declarations and the currently selected point.
package gridcontext

import (
	"context"
	"fmt"
	"reflect"
	"slices"
	"strings"

	"github.com/haokejie/antgo-ui/internal/protocol"
	schema "github.com/haokejie/antgo-ui/internal/schema/grid"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themecss"
)

type contextKey struct{}

func With(ctx context.Context, state *protocol.GridRowContext) context.Context {
	return context.WithValue(ctx, contextKey{}, Clone(state))
}
func Current(ctx context.Context) *protocol.GridRowContext {
	state, _ := ctx.Value(contextKey{}).(*protocol.GridRowContext)
	return Clone(state)
}

// Row prepares the same declaration for a Row and a parent that must render its
// Go children before emitting the Row's final attributes.
func Row(owner string, wrap *bool, gutter any) (*protocol.GridRowContext, error) {
	row := &protocol.GridRowContext{Owner: owner, Point: "ssr", Wrap: wrap}
	if gutter == nil {
		gutter = 0
	}
	v := reflect.ValueOf(gutter)
	var err error
	if v.Kind() == reflect.Array || v.Kind() == reflect.Slice {
		if v.Len() != 2 {
			return nil, fmt.Errorf("grid: gutter pair requires two entries")
		}
		row.Horizontal, err = Gutter(v.Index(0).Interface())
		if err == nil {
			row.Vertical, err = Gutter(v.Index(1).Interface())
		}
	} else {
		row.Horizontal, err = Gutter(gutter)
	}
	return row, err
}
func cloneValue[T any](ptr *T) *T {
	if ptr == nil {
		return nil
	}
	v := *ptr
	return &v
}

func cloneGap(g protocol.GridGap) protocol.GridGap {
	return protocol.GridGap{Number: cloneValue(g.Number), Text: cloneValue(g.Text), Empty: cloneValue(g.Empty)}
}

func cloneGutter(g *protocol.GridGutter) *protocol.GridGutter {
	if g == nil {
		return nil
	}
	out := &protocol.GridGutter{}
	if g.Scalar != nil {
		v := cloneGap(*g.Scalar)
		out.Scalar = &v
	}
	if g.Responsive != nil {
		values := make(map[string]protocol.GridGap, len(g.Responsive.Values))
		for k, v := range g.Responsive.Values {
			values[k] = cloneGap(v)
		}
		out.Responsive = &protocol.GridResponsiveGutter{Values: values}
	}
	return out
}

func Clone(state *protocol.GridRowContext) *protocol.GridRowContext {
	if state == nil {
		return nil
	}
	out := *state
	out.Wrap = cloneValue(state.Wrap)
	out.Horizontal, out.Vertical = cloneGutter(state.Horizontal), cloneGutter(state.Vertical)
	return &out
}

// The vocabulary is fixed by the bundled Grid schema. Both lists are read-only.
func Points() []string { return schema.Source.Points }
func Keys() []string   { return keys }

var keys = func() []string {
	keys := []string{"ssr", "none", "xs"}
	for _, p := range Points()[1:] {
		keys = append(keys, p, p+"-xs")
	}
	return keys
}()

func Validate(state *protocol.GridRowContext) error {
	if state == nil {
		return nil
	}
	if state.Owner == "" || !slices.Contains(Keys(), state.Point) {
		return fmt.Errorf("grid: invalid Row owner or point")
	}
	for _, g := range []*protocol.GridGutter{state.Horizontal, state.Vertical} {
		if err := ValidateGutter(g); err != nil {
			return err
		}
	}
	return nil
}
func ValidateGutter(g *protocol.GridGutter) error {
	if g == nil {
		return nil
	}
	if (g.Scalar == nil) == (g.Responsive == nil) {
		return fmt.Errorf("grid: gutter requires scalar or responsive map")
	}
	if g.Scalar != nil {
		return ValidateGap(*g.Scalar)
	}
	for point, gap := range g.Responsive.Values {
		if !slices.Contains(Points(), point) {
			return fmt.Errorf("grid: unknown breakpoint %q", point)
		}
		if err := ValidateGap(gap); err != nil {
			return err
		}
	}
	return nil
}
func ValidateGap(g protocol.GridGap) error {
	n := 0
	if g.Number != nil {
		n++
		if _, _, err := semanticstyles.Scalar(*g.Number, "px"); err != nil {
			return err
		}
	}
	if g.Text != nil {
		n++
		if _, err := themecss.Value(*g.Text); err != nil {
			return err
		}
	}
	if g.Empty != nil {
		n++
		if !*g.Empty {
			return fmt.Errorf("grid: invalid null gap marker")
		}
	}
	if n != 1 {
		return fmt.Errorf("grid: gap requires one scalar")
	}
	return nil
}
func Gutter(value any) (*protocol.GridGutter, error) {
	if value == nil {
		return nil, nil
	}
	v := reflect.ValueOf(value)
	if v.Kind() == reflect.Map {
		if v.Type().Key().Kind() != reflect.String {
			return nil, fmt.Errorf("grid: breakpoint map needs string keys")
		}
		out := &protocol.GridGutter{Responsive: &protocol.GridResponsiveGutter{Values: map[string]protocol.GridGap{}}}
		for _, key := range v.MapKeys() {
			g, err := Gap(v.MapIndex(key).Interface())
			if err != nil {
				return nil, err
			}
			out.Responsive.Values[key.String()] = g
		}
		return out, ValidateGutter(out)
	}
	g, err := Gap(value)
	return &protocol.GridGutter{Scalar: &g}, err
}
func Gap(value any) (protocol.GridGap, error) {
	if value == nil {
		yes := true
		return protocol.GridGap{Empty: &yes}, nil
	}
	s, _, err := semanticstyles.Scalar(value, "")
	if err != nil {
		return protocol.GridGap{}, err
	}
	v := reflect.ValueOf(value)
	if v.Kind() == reflect.String {
		return protocol.GridGap{Text: &s}, nil
	}
	var f float64
	switch v.Kind() {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		f = float64(v.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		f = float64(v.Uint())
	case reflect.Float32, reflect.Float64:
		f = v.Float()
	default:
		return protocol.GridGap{}, fmt.Errorf("grid: gutter requires number, CSS string or breakpoint map")
	}
	return protocol.GridGap{Number: &f}, nil
}
func Select(g *protocol.GridGutter, point string) *protocol.GridGap {
	if g == nil {
		return nil
	}
	if g.Scalar != nil {
		copy := *g.Scalar
		return &copy
	}
	if point == "none" {
		return nil
	}
	points := Points()
	base := strings.TrimSuffix(point, "-xs")
	limit := slices.Index(points, base)
	includeXS := point == "ssr" || point == "xs" || strings.HasSuffix(point, "-xs")
	if point == "ssr" {
		limit = len(points) - 1
	}
	for i := limit; i >= 0; i-- {
		if i == 0 && !includeXS {
			continue
		}
		if v, ok := g.Responsive.Values[points[i]]; ok {
			return &v
		}
	}
	return nil
}
func Value(g *protocol.GridGap, divisor float64) (string, bool) {
	if g == nil || g.Empty != nil {
		return "", false
	}
	if g.Number != nil {
		s, _, _ := semanticstyles.Scalar(*g.Number/divisor, "px")
		return s, *g.Number != 0
	}
	if g.Text != nil {
		if divisor == 1 {
			return *g.Text, *g.Text != ""
		}
		d, _, _ := semanticstyles.Scalar(divisor, "")
		return "calc(" + *g.Text + " / " + d + ")", *g.Text != ""
	}
	return "", false
}
func Variable(root, component, suffix string) string {
	return "--" + strings.ReplaceAll(root, ".", "") + "-" + component + "-" + suffix
}
