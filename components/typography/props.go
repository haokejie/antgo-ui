package typography

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"maps"
	"math"
	"reflect"
	"slices"
)

func cloneNodes(raw any) any {
	if list, ok := raw.([]content.Node); ok {
		return slices.Clone(list)
	}
	return raw
}
func cloneBase(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.Nodes = slices.Clone(p.Nodes)
	p.Style = maps.Clone(p.Style)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Styles = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	return p
}
func cloneBlock(p BlockProps) BlockProps {
	p.Props = cloneBase(p.Props)
	if p.Actions != nil {
		copy := *p.Actions
		p.Actions = &copy
	}
	if v, ok := p.Shimmer.(*ShimmerConfig); ok && v != nil {
		copy := *v
		p.Shimmer = &copy
	}
	switch v := p.Copyable.(type) {
	case CopyConfig:
		v.Text = cloneCopyText(v.Text)
		v.Icon, v.Tooltips = cloneNodes(v.Icon), cloneNodes(v.Tooltips)
		p.Copyable = v
	case *CopyConfig:
		if v != nil {
			copy := *v
			copy.Text = cloneCopyText(copy.Text)
			copy.Icon, copy.Tooltips = cloneNodes(copy.Icon), cloneNodes(copy.Tooltips)
			p.Copyable = &copy
		}
	}
	cloneEdit := func(v EditConfig) EditConfig {
		v.TriggerType = slices.Clone(v.TriggerType)
		if opts, ok := v.AutoSize.(*input.AutoSizeOptions); ok && opts != nil {
			copy := *opts
			v.AutoSize = &copy
		}
		return v
	}
	switch v := p.Editable.(type) {
	case EditConfig:
		p.Editable = cloneEdit(v)
	case *EditConfig:
		if v != nil {
			copy := cloneEdit(*v)
			p.Editable = &copy
		}
	}
	cloneEllipsis := func(v EllipsisConfig) EllipsisConfig {
		if q, ok := v.Tooltip.(tooltip.Props); ok {
			v.Tooltip = tooltip.CloneProps(q)
		}
		if q, ok := v.Tooltip.(*tooltip.Props); ok && q != nil {
			copy := tooltip.CloneProps(*q)
			v.Tooltip = &copy
		}
		return v
	}
	switch v := p.Ellipsis.(type) {
	case EllipsisConfig:
		p.Ellipsis = cloneEllipsis(v)
	case *EllipsisConfig:
		if v != nil {
			copy := cloneEllipsis(*v)
			p.Ellipsis = &copy
		}
	}
	return p
}
func finite(n float64) bool {
	return !math.IsNaN(n) && !math.IsInf(n, 0) && math.Abs(n) <= 9007199254740991
}
func hasChild(node templ.Component) bool {
	if node == nil {
		return false
	}
	v := reflect.ValueOf(node)
	if v.Kind() == reflect.Pointer && v.IsNil() {
		return false
	}
	return !(v.Kind() == reflect.Func && v.Pointer() == reflect.ValueOf(templ.NopComponent).Pointer())
}
func shimmerStyle(ctx context.Context, raw any, rootPrefix string, style semantic.Style) (semantic.Style, error) {
	var cfg ShimmerConfig
	switch v := raw.(type) {
	case nil:
		return nil, nil
	case bool:
		if !v {
			return nil, nil
		}
	case ShimmerConfig:
		cfg = v
	case *ShimmerConfig:
		if v == nil {
			return nil, nil
		}
		cfg = *v
	default:
		return nil, fmt.Errorf("typography: shimmer requires bool or ShimmerConfig")
	}
	switch cfg.Duration.(type) {
	case nil, int, float64, [2]float64, [2]int:
	default:
		return nil, fmt.Errorf("typography: shimmer duration requires a number or [2]float64")
	}
	var times [2]float64
	if err := evaluate(ctx, "resolveShimmer", cfg, &times); err != nil {
		return nil, err
	}
	variables := semantic.Style{}
	for i, name := range []string{"motion-time", "wait-time"} {
		if !finite(times[i]) {
			return nil, fmt.Errorf("typography: invalid shimmer duration")
		}
		key := "--" + rootPrefix + "-typography-shimmer-" + name
		if _, overridden := style[key]; !overridden {
			variables[key] = themeengine.NumberString(times[i])
		}
	}
	return variables, nil
}
func effectiveCopy(raw any) (*CopyConfig, error) {
	switch v := raw.(type) {
	case nil:
		return nil, nil
	case bool:
		if v {
			return &CopyConfig{}, nil
		}
		return nil, nil
	case CopyConfig:
		return &v, nil
	case *CopyConfig:
		return v, nil
	default:
		return nil, fmt.Errorf("typography: copyable requires bool or CopyConfig")
	}
}
func effectiveEdit(raw any) (*EditConfig, error) {
	switch v := raw.(type) {
	case nil:
		return nil, nil
	case bool:
		if v {
			return &EditConfig{}, nil
		}
		return nil, nil
	case EditConfig:
		return &v, nil
	case *EditConfig:
		return v, nil
	default:
		return nil, fmt.Errorf("typography: editable requires bool or EditConfig")
	}
}
func effectiveEllipsis(raw any) (*EllipsisConfig, error) {
	switch v := raw.(type) {
	case nil:
		return nil, nil
	case bool:
		if v {
			return &EllipsisConfig{}, nil
		}
		return nil, nil
	case EllipsisConfig:
		return &v, nil
	case *EllipsisConfig:
		return v, nil
	default:
		return nil, fmt.Errorf("typography: ellipsis requires bool or EllipsisConfig")
	}
}
func boolSource(ctx context.Context, value, defaultValue option.Value[bool], binding state.Binding[bool]) (bool, bool, *protocol.ValueBinding, error) {
	if binding.IsSet() {
		if value.IsSet() || defaultValue.IsSet() {
			return false, false, nil, fmt.Errorf("typography: Bind and declared state are mutually exclusive")
		}
		data, initial, err := binding.Source(ctx)
		if err != nil {
			return false, false, nil, err
		}
		wire, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", data)
		if err != nil {
			return false, false, nil, err
		}
		if err = control.ValidateBooleanBinding(ctx, &wire, "Typography"); err != nil {
			return false, false, nil, err
		}
		return initial, true, &wire, nil
	}
	if value.IsSet() {
		return value.Or(false), true, nil, nil
	}
	return defaultValue.Or(false), false, nil, nil
}
func sourceValue(n content.Node, owner, part string, index int) (any, error) {
	if err := n.Validate(); err != nil {
		return nil, err
	}
	switch n.Kind() {
	case "":
		return nil, nil
	case "null":
		return nil, nil
	case "text":
		return n.TextValue(), nil
	case "number":
		return n.NumberValue(), nil
	case "bool":
		return n.BoolValue(), nil
	default:
		return map[string]any{"kind": "element", "owner": owner, "part": part, "index": index}, nil
	}
}
func copyText(ctx context.Context, raw any) (protocol.ComputedValue, *protocol.Expression, *protocol.TypographyCopyTextSource, error) {
	value := protocol.ComputedValue{Kind: "undefined"}
	switch v := raw.(type) {
	case nil:
		return value, nil, nil, nil
	case string:
		var out []protocol.ComputedValue
		err := evaluate(ctx, "encode", []any{v}, &out)
		if err != nil {
			return value, nil, nil, err
		}
		return out[0], nil, nil, nil
	case expr.Expression:
		data, err := v.JSON(false)
		if err != nil || len(data) == 0 {
			return value, nil, nil, err
		}
		tree, err := protocol.Decode[protocol.Expression]("Expression", data)
		return value, &tree, nil, err
	case CopyTextSource:
		source, err := copySourceWire(v)
		return value, nil, source, err
	case *CopyTextSource:
		if v == nil {
			return value, nil, nil, fmt.Errorf("typography: copy text source cannot be nil")
		}
		source, err := copySourceWire(*v)
		return value, nil, source, err
	default:
		return value, nil, nil, fmt.Errorf("typography: copy text requires string, expr.Expression or CopyTextSource; Go async text needs an explicit HTTP source")
	}
}
func pair(raw any) ([]content.Node, error) {
	switch v := raw.(type) {
	case nil:
		return []content.Node{}, nil
	case content.Node:
		return []content.Node{v}, nil
	case bool:
		return []content.Node{content.Bool(v), content.Bool(v)}, nil
	case []content.Node:
		return slices.Clone(v), nil
	default:
		return nil, fmt.Errorf("typography: icon/tooltips requires content.Node, bool or []content.Node")
	}
}
func styleOf(state protocol.SemanticState, part string) semantic.Style {
	for _, style := range state.Styles {
		if style.Part == part {
			return maps.Clone(style.Properties)
		}
	}
	return nil
}

var semanticParts = []string{"root", "actions", "action", "textarea"}

func semantics(ctx context.Context, p Props, info any, d *semantic.Config) (protocol.SemanticState, error) {
	provider, local := semantic.Slots{}, semantic.Slots{}
	var err error
	if d.Resolve.IsSet() {
		provider, err = semanticstyles.Registry(ctx).Resolve(d.Resolve, semantic.Info{Props: info})
		if err != nil {
			return protocol.SemanticState{}, err
		}
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: info}))
	}
	for _, s := range []semantic.Slots{{ClassNames: d.ClassNames, Styles: d.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err = semanticstyles.ValidateSlots(s, semanticParts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	out := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(semantic.ClassNames{"root": d.Class}, d.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: []protocol.SemanticStyle{}}
	for _, part := range semanticParts {
		layers := []semantic.Style{d.Styles[part], provider.Styles[part]}
		if part == "root" {
			layers = append(layers, d.Style)
		}
		layers = append(layers, p.Styles[part], local.Styles[part])
		if part == "root" {
			layers = append(layers, p.Style)
		}
		out.Styles = append(out.Styles, semanticstyles.OrderedStyle(part, layers...))
	}
	return out, nil
}
