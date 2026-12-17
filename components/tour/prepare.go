package tour

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"maps"
	"math"
	"slices"
)

var parts = []string{"root", "cover", "close", "mask", "section", "footer", "actions", "indicator", "indicators", "header", "title", "description"}

func clone(p Props) Props {
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	p.Steps = slices.Clone(p.Steps)
	for i := range p.Steps {
		s := &p.Steps[i]
		s.Style = maps.Clone(s.Style)
		s.ClassNames = maps.Clone(s.ClassNames)
		if s.Styles != nil {
			s.Styles = semantic.Clone(semantic.Slots{Styles: s.Styles}).Styles
		}
	}
	return p
}
func semantics(ctx context.Context, p Props, d *config.TourConfig, index int) (protocol.SemanticState, error) {
	if p.BindOpen.IsSet() {
		p.Open = option.Some(true)
	}
	if p.BindCurrent.IsSet() {
		p.Current = option.Some(index)
	}
	base := semantic.Slots{ClassNames: d.ClassNames, Styles: d.Styles}
	own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
	provider, local := semantic.Slots{}, semantic.Slots{}
	if d.Resolve.IsSet() {
		v, e := semanticstyles.Registry(ctx).Resolve(d.Resolve, semantic.Info{Props: clone(p)})
		if e != nil {
			return protocol.SemanticState{}, e
		}
		provider = v
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: clone(p)}))
	}
	for _, v := range []semantic.Slots{base, provider, own, local} {
		if e := semanticstyles.ValidateSlots(v, parts...); e != nil {
			return protocol.SemanticState{}, e
		}
	}
	out := protocol.SemanticState{Key: fmt.Sprintf("step-%d", index), ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, own.ClassNames, local.ClassNames), Styles: []protocol.SemanticStyle{}}

	for _, part := range parts {
		layers := []semantic.Style{base.Styles[part], provider.Styles[part], own.Styles[part], local.Styles[part]}
		if part == "mask" {
			layers = []semantic.Style{base.Styles["root"], provider.Styles["root"], base.Styles["mask"], provider.Styles["mask"], d.Style, own.Styles["root"], local.Styles["root"], own.Styles["mask"], local.Styles["mask"], p.Style}
		}
		out.Styles = append(out.Styles, semanticstyles.OrderedStyle(part, layers...))
	}
	return out, semanticstyles.Validate([]protocol.SemanticState{out}, parts...)
}
func panelSemantics(global protocol.SemanticState, s Step) (protocol.SemanticState, error) {
	out := global
	if s.ClassNames != nil {
		out.ClassNames = maps.Clone(s.ClassNames)
	}
	if s.Styles != nil {
		out.Styles = []protocol.SemanticStyle{}
		for _, part := range parts {
			out.Styles = append(out.Styles, semanticstyles.OrderedStyle(part, s.Styles[part]))
		}
	}
	return out, semanticstyles.Validate([]protocol.SemanticState{out}, parts...)
}
func arrow(v any) (any, error) {
	switch a := v.(type) {
	case nil:
		return nil, nil
	case bool:
		return a, nil
	case ArrowOptions:
		return map[string]any{"pointAtCenter": a.PointAtCenter}, nil
	default:
		return nil, fmt.Errorf("tour: Arrow requires bool or ArrowOptions")
	}
}
func mask(v any) (any, error) {
	switch m := v.(type) {
	case nil:
		return nil, nil
	case bool:
		return m, nil
	case MaskOptions:
		out := map[string]any{"style": m.Style}
		if m.Color != "" {
			out["color"] = m.Color
		}
		return out, nil
	default:
		return nil, fmt.Errorf("tour: Mask requires bool or MaskOptions")
	}
}
func scroll(v any) (any, error) {
	switch s := v.(type) {
	case nil:
		return nil, nil
	case bool:
		return s, nil
	case ScrollOptions:
		out := map[string]any{}
		for k, v := range map[string]string{"block": s.Block, "inline": s.Inline, "behavior": s.Behavior} {
			if v != "" {
				out[k] = v
			}
		}
		if s.Block != "" && s.Block != "start" && s.Block != "center" && s.Block != "end" && s.Block != "nearest" {
			return nil, fmt.Errorf("tour: invalid scroll block")
		}
		if s.Inline != "" && s.Inline != "start" && s.Inline != "center" && s.Inline != "end" && s.Inline != "nearest" {
			return nil, fmt.Errorf("tour: invalid scroll inline")
		}
		if s.Behavior != "" && s.Behavior != "auto" && s.Behavior != "instant" && s.Behavior != "smooth" {
			return nil, fmt.Errorf("tour: invalid scroll behavior")
		}
		return out, nil
	default:
		return nil, fmt.Errorf("tour: ScrollIntoView requires bool or ScrollOptions")
	}
}
func iconValue(n content.Node, name string, icons map[string]content.Node) any {
	if !n.IsSet() {
		return nil
	}
	if n.IsNullish() {
		return nil
	}
	switch n.Kind() {
	case "bool":
		return n.BoolValue()
	case "number":
		if !n.Truthy() {
			return n.NumberValue()
		}
	case "text":
		if !n.Truthy() {
			return n.TextValue()
		}
	}
	icons[name] = n
	return name
}
func closable(v any, name string, icons map[string]content.Node) (any, error) {
	switch c := v.(type) {
	case nil:
		return nil, nil
	case bool:
		return c, nil
	case ClosableOptions:
		out := map[string]any{}
		for k, v := range c.Attrs {
			if !(len(k) > 5 && k[:5] == "aria-" || len(k) > 5 && k[:5] == "data-" || k == "role") {
				return nil, fmt.Errorf("tour: Closable.Attrs only accepts aria/data/role")
			}
			out[k] = v
		}
		if c.CloseIcon.IsSet() {
			out["closeIcon"] = iconValue(c.CloseIcon, name, icons)
		}
		return out, nil
	default:
		return nil, fmt.Errorf("tour: Closable requires bool or ClosableOptions")
	}
}
func rules(ctx context.Context, p Props, s Step, d *config.TourConfig) (map[string]any, content.Node, error) {
	root, step := map[string]any{}, map[string]any{}
	icons := map[string]content.Node{}
	ci := p.CloseIcon
	if ci.IsNullish() {
		ci = d.CloseIcon
	}
	inputs := []struct {
		out   map[string]any
		name  string
		value any
		parse func(any) (any, error)
	}{{root, "arrow", p.Arrow, arrow}, {step, "arrow", s.Arrow, arrow}, {root, "mask", p.Mask, mask}, {step, "mask", s.Mask, mask}, {root, "scrollIntoViewOptions", p.ScrollIntoView, scroll}, {step, "scrollIntoViewOptions", s.ScrollIntoView, scroll}}
	for _, input := range inputs {
		v, e := input.parse(input.value)
		if e != nil {
			return nil, content.Node{}, e
		}
		if input.value != nil {
			input.out[input.name] = v
		}
	}
	if p.Placement != "" {
		root["placement"] = p.Placement
	}
	if s.Placement != "" {
		step["placement"] = s.Placement
	}
	if ci.IsSet() {
		root["closeIcon"] = iconValue(ci, "@root-icon", icons)
	}
	if s.CloseIcon.IsSet() {
		step["closeIcon"] = iconValue(s.CloseIcon, "@step-icon", icons)
	}
	for _, x := range []struct {
		o map[string]any
		v any
		n string
	}{{root, p.Closable, "@root-closable-icon"}, {step, s.Closable, "@step-closable-icon"}} {
		if x.v != nil {
			v, e := closable(x.v, x.n, icons)
			if e != nil {
				return nil, content.Node{}, e
			}
			x.o["closable"] = v
		}
	}
	var out map[string]any
	if e := run(ctx, "prepareRules", map[string]any{"props": root, "step": step}, &out); e != nil {
		return nil, content.Node{}, e
	}
	selected := content.Node{}
	if token, ok := out["icon"].(string); ok {
		selected = icons[token]
	}
	return out, selected, nil
}
func gapOptions(ctx context.Context, p GapOptions) (map[string]any, error) {
	x, y := 6.0, 6.0
	switch v := p.Offset.(type) {
	case nil:
	case float64:
		x, y = v, v
	case int:
		x, y = float64(v), float64(v)
	case [2]float64:
		x, y = v[0], v[1]
	default:
		return nil, fmt.Errorf("tour: Gap.Offset requires number or [2]float64")
	}
	r := p.Radius.Or(2)
	for _, v := range []float64{x, y, r} {
		if math.IsNaN(v) || math.IsInf(v, 0) {
			return nil, fmt.Errorf("tour: nonfinite gap")
		}
	}
	if p.Radius.IsNull() {
		return nil, fmt.Errorf("tour: null gap radius")
	}
	if p.Offset != nil && (p.BindOffsetX.IsSet() || p.BindOffsetY.IsSet()) || p.Radius.IsSet() && p.BindRadius.IsSet() {
		return nil, fmt.Errorf("tour: bound gap values conflict with static declarations")
	}
	out := map[string]any{"offsetX": x, "offsetY": y, "radius": r}
	for name, source := range map[string]state.Binding[float64]{"offsetX": p.BindOffsetX, "offsetY": p.BindOffsetY, "radius": p.BindRadius} {
		if !source.IsSet() {
			continue
		}
		value, _, binding, err := control.Resolve(control.WithoutField(ctx), option.Value[float64]{}, option.Value[float64]{}, source, 0)
		if err != nil {
			return nil, err
		}
		if err = control.ValidateNumberBinding(ctx, binding, "tour"); err != nil {
			return nil, err
		}
		if math.Abs(value) > 9007199254740991 {
			return nil, fmt.Errorf("tour: unsafe gap")
		}
		out[name] = value
		out[name+"Binding"] = binding
	}
	return out, nil
}

func resolveValue[T any](ctx context.Context, value, initial option.Value[T], binding state.Binding[T], zero T) (T, bool, *protocol.ValueBinding, error) {
	if initial.IsNull() {
		return zero, false, nil, fmt.Errorf("tour: null default")
	}
	return control.Resolve(control.WithoutField(ctx), value, option.Value[T]{}, binding, initial.Or(zero))
}
