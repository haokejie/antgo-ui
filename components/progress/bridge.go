package progress

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"slices"
	"strings"
)

// CloneProps snapshots the mutable declarations used by a composite component.
// Function declarations and model bindings keep their original identities.
func CloneProps(p Props) Props { return clone(p) }

// NativeProps describes the native data props without executing Go callbacks.
// Composite components keep the typed Props alongside this projection so model
// bindings, ordered gradients and real Go content never become JSON substitutes.
func NativeProps(p Props) (map[string]any, error) {
	if _, err := input(p); err != nil {
		return nil, err
	}
	out := map[string]any{}
	for name, text := range map[string]string{"prefixCls": p.PrefixCls, "className": p.Class, "rootClassName": p.RootClass, "type": string(p.Type), "status": string(p.Status), "strokeLinecap": p.StrokeLinecap, "gapPlacement": p.GapPlacement} {
		if text != "" {
			out[name] = text
		}
	}
	for name, number := range map[string]option.Value[float64]{"percent": p.Percent, "strokeWidth": p.StrokeWidth, "width": p.Width, "gapDegree": p.GapDegree, "steps": p.Steps} {
		nativeOption(out, name, number)
	}
	nativeOption(out, "showInfo", p.ShowInfo)
	nativeOption(out, "railColor", p.RailColor)
	nativeOption(out, "trailColor", p.TrailColor)
	nativeOption(out, "gapPosition", p.GapPosition)
	if p.Size != nil {
		switch size := p.Size.(type) {
		case SizePair:
			pair := []any{size.Width}
			if height, ok := size.Height.Get(); ok {
				pair = append(pair, height)
			}
			out["size"] = pair
		case SizeBox:
			box := map[string]any{}
			nativeOption(box, "width", size.Width)
			nativeOption(box, "height", size.Height)
			out["size"] = box
		default:
			out["size"] = p.Size
		}
	}
	if p.StrokeColor != nil {
		if gradient, ok := p.StrokeColor.(Gradient); ok {
			colors := map[string]any{}
			for _, stop := range gradient {
				colors[stop.Position] = stop.Color
			}
			out["strokeColor"] = colors
		} else {
			out["strokeColor"] = p.StrokeColor
		}
	}
	if p.StepOptions != nil {
		steps := map[string]any{"count": p.StepOptions.Count}
		nativeOption(steps, "gap", p.StepOptions.Gap)
		out["steps"] = steps
	}
	if p.Success != nil {
		success := map[string]any{}
		nativeOption(success, "percent", p.Success.Percent)
		if p.Success.StrokeColor != "" {
			success["strokeColor"] = p.Success.StrokeColor
		}
		out["success"] = success
	}
	if p.PercentPosition.Align != "" || p.PercentPosition.Type != "" {
		position := map[string]any{}
		if p.PercentPosition.Align != "" {
			position["align"] = p.PercentPosition.Align
		}
		if p.PercentPosition.Type != "" {
			position["type"] = p.PercentPosition.Type
		}
		out["percentPosition"] = position
	}
	if p.Style != nil {
		out["style"] = maps.Clone(p.Style)
	}
	if p.ClassNames != nil {
		out["classNames"] = maps.Clone(p.ClassNames)
	}
	if p.Styles != nil {
		out["styles"] = semantic.Clone(semantic.Slots{Styles: p.Styles}).Styles
	}
	for _, name := range []string{"aria-label", "aria-labelledby", "aria-valuenow"} {
		if v, ok := p.Attrs[name]; ok {
			out[name] = v
		}
	}
	return out, nil
}

func nativeOption[T any](out map[string]any, name string, v option.Value[T]) {
	if v.IsNull() {
		out[name] = nil
	} else if own, ok := v.Get(); ok {
		out[name] = own
	}
}
func nativeRead[T any](raw value.Value, name string, out *option.Value[T]) error {
	v, exists, err := raw.Lookup(name)
	if err != nil || !exists || v.IsUndefined() {
		return err
	}
	if v.IsNull() {
		*out = option.Null[T]()
		return nil
	}
	var decoded T
	if err = v.Decode(&decoded); err != nil {
		return fmt.Errorf("progress: invalid %s: %w", name, err)
	}
	*out = option.Some(decoded)
	return nil
}

// PropsFromNative reads native data shapes, including Provider data, in the same
// package that owns Progress's validation and renderer.
func PropsFromNative(raw value.Value) (Props, error) {
	p := Props{}
	if raw.Kind() != "object" {
		return p, fmt.Errorf("progress: native props require an object")
	}
	for name, target := range map[string]*string{"prefixCls": &p.PrefixCls, "className": &p.Class, "rootClassName": &p.RootClass, "strokeLinecap": &p.StrokeLinecap, "gapPlacement": &p.GapPlacement} {
		v, exists, err := raw.Lookup(name)
		if err != nil {
			return p, err
		}
		if exists && !v.IsUndefined() {
			if err = v.Decode(target); err != nil {
				return p, err
			}
		}
	}
	for name, target := range map[string]*option.Value[float64]{"percent": &p.Percent, "strokeWidth": &p.StrokeWidth, "width": &p.Width, "gapDegree": &p.GapDegree} {
		if err := nativeRead(raw, name, target); err != nil {
			return p, err
		}
	}
	if err := nativeRead(raw, "showInfo", &p.ShowInfo); err != nil {
		return p, err
	}
	for name, target := range map[string]*option.Value[string]{"railColor": &p.RailColor, "trailColor": &p.TrailColor, "gapPosition": &p.GapPosition} {
		if err := nativeRead(raw, name, target); err != nil {
			return p, err
		}
	}
	for name, target := range map[string]any{"type": &p.Type, "status": &p.Status, "style": &p.Style, "classNames": &p.ClassNames, "styles": &p.Styles, "percentPosition": &p.PercentPosition} {
		v, exists, err := raw.Lookup(name)
		if err != nil {
			return p, err
		}
		if exists && !v.IsUndefined() {
			if err = v.Decode(target); err != nil {
				return p, err
			}
		}
	}
	if size, exists, err := raw.Lookup("size"); err != nil {
		return p, err
	} else if exists && !size.IsUndefined() {
		if size.Kind() == "object" {
			box := SizeBox{}
			if err = nativeRead(size, "width", &box.Width); err != nil {
				return p, err
			}
			if err = nativeRead(size, "height", &box.Height); err != nil {
				return p, err
			}
			p.Size = box
		} else {
			if err = size.Decode(&p.Size); err != nil {
				return p, err
			}
		}
	}
	if colors, exists, err := raw.Lookup("strokeColor"); err != nil {
		return p, err
	} else if exists && !colors.IsUndefined() {
		switch colors.Kind() {
		case "object":
			var fields map[string]string
			if err = colors.Decode(&fields); err != nil {
				return p, err
			}
			names := make([]string, 0, len(fields))
			for name := range fields {
				names = append(names, name)
			}
			slices.Sort(names)
			gradient := Gradient{}
			for _, name := range names {
				gradient = append(gradient, ColorStop{Position: name, Color: fields[name]})
			}
			p.StrokeColor = gradient
		case "array":
			var list []string
			if err = colors.Decode(&list); err != nil {
				return p, err
			}
			p.StrokeColor = list
		default:
			if err = colors.Decode(&p.StrokeColor); err != nil {
				return p, err
			}
		}
	}
	if steps, exists, err := raw.Lookup("steps"); err != nil {
		return p, err
	} else if exists && !steps.IsUndefined() {
		if steps.Kind() == "object" {
			var count float64
			v, exists, err := steps.Lookup("count")
			if err != nil || !exists {
				return p, fmt.Errorf("progress: steps require count")
			}
			if err = v.Decode(&count); err != nil {
				return p, err
			}
			p.StepOptions = &StepOptions{Count: count}
			if err = nativeRead(steps, "gap", &p.StepOptions.Gap); err != nil {
				return p, err
			}
		} else {
			if err = nativeRead(raw, "steps", &p.Steps); err != nil {
				return p, err
			}
		}
	}
	if success, exists, err := raw.Lookup("success"); err != nil {
		return p, err
	} else if exists && !success.IsUndefined() && !success.IsNull() {
		p.Success = &SuccessOptions{}
		if err = nativeRead(success, "percent", &p.Success.Percent); err != nil {
			return p, err
		}
		v, exists, err := success.Lookup("strokeColor")
		if err != nil {
			return p, err
		}
		if exists && !v.IsUndefined() {
			if err = v.Decode(&p.Success.StrokeColor); err != nil {
				return p, err
			}
		}
	}
	p.Attrs = templ.Attributes{}
	for _, name := range []string{"aria-label", "aria-labelledby", "aria-valuenow"} {
		v, exists, err := raw.Lookup(name)
		if err != nil {
			return p, err
		}
		if exists && !v.IsUndefined() {
			var own any
			if err = v.Decode(&own); err != nil {
				return p, err
			}
			p.Attrs[name] = own
		}
	}
	return p, nil
}

// OverlayNative preserves typed declarations while applying the final native
// Upload spread for type, percent and file-provided ARIA values.
func OverlayNative(p Props, raw value.Value) (Props, error) {
	p = clone(p)
	derived, err := PropsFromNative(raw)
	if err != nil {
		return p, err
	}
	p.Type, p.Percent = derived.Type, derived.Percent
	if p.Attrs == nil {
		p.Attrs = templ.Attributes{}
	}
	for name, v := range derived.Attrs {
		p.Attrs[name] = v
	}
	return p, nil
}

type parentModeKey struct{}

// NewParent prepares a real Progress for its composite owner. Go callbacks are
// resolved through that owner's explicit Renderer, never from inert prototypes.
func NewParent(p Props) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return New(p).Render(context.WithValue(ctx, parentModeKey{}, true), w)
	})
}

type ParentResult struct {
	Parameters protocol.ProgressParameters
	Semantics  protocol.SemanticState
	BaseClass  string
	Format     content.Node
	HasFormat  bool
}

// ResolveParent evaluates only the callbacks reached by the real Progress input.
// Its result is derived presentation; it does not own percent or success state.
func ResolveParent(ctx context.Context, p Props, params protocol.ProgressParameters) (ParentResult, error) {
	p = clone(p)
	if _, err := protocol.Marshal("ProgressParameters", params); err != nil {
		return ParentResult{}, err
	}
	if err := resolveRounding(p, &params, false); err != nil {
		return ParentResult{}, err
	}
	l, err := calculate(params)
	if err != nil {
		return ParentResult{}, err
	}
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return ParentResult{}, err
	}
	defaults := settings.Progress
	if defaults == nil {
		defaults = &semantic.Config{}
	}
	p.Percent = option.Some(params.Percent)
	p.Bind = state.Binding[float64]{}
	if p.Success != nil && params.HasSuccess {
		p.Success.Percent = option.Some(params.SuccessPercent)
		p.Success.Bind = state.Binding[float64]{}
	}
	selected, base, err := resolveSemantics(ctx, p, params, defaults, false)
	if err != nil {
		return ParentResult{}, err
	}
	out := ParentResult{Parameters: params, Semantics: selected, BaseClass: base, HasFormat: params.ShowInfo && p.Format != nil}
	if out.HasFormat {
		out.Format = p.Format(l.Percent, l.Success)
		if err = out.Format.Validate(); err != nil {
			return ParentResult{}, err
		}
	}
	return out, nil
}

func resolveRounding(p Props, params *protocol.ProgressParameters, skip bool) error {
	if p.Rounding == nil || params.Type != "line" || params.StepsKind != "object" && params.StepsCount == 0 {
		return nil
	}
	params.Rounding = "custom"
	if !skip {
		params.CustomRounded = p.Rounding(params.StepsCount * params.Percent / 100)
	}
	if !finite(params.CustomRounded) {
		return fmt.Errorf("progress: rounding returned non-finite number")
	}
	return nil
}

func resolveSemantics(ctx context.Context, p Props, params protocol.ProgressParameters, defaults *semantic.Config, skip bool) (protocol.SemanticState, string, error) {
	semanticProps := clone(p)
	semanticProps.Type = Type(params.Type)
	semanticProps.Percent = option.Some(params.Percent)
	semanticProps.ShowInfo = option.Some(params.ShowInfo)
	if semanticProps.Size == nil {
		semanticProps.Size = "medium"
	}
	provider, local := semantic.Slots{}, semantic.Slots{}
	if !skip && defaults.Resolve.IsSet() {
		v, err := semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: clone(semanticProps)})
		if err != nil {
			return protocol.SemanticState{}, "", err
		}
		provider = v
	}
	if !skip && p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: clone(semanticProps)}))
	}
	for _, s := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err := semanticstyles.ValidateSlots(s, parts...); err != nil {
			return protocol.SemanticState{}, "", err
		}
	}
	styles := semantic.Styles{}
	for _, part := range parts {
		styles[part] = semanticstyles.MergeStyle(defaults.Styles[part], provider.Styles[part], p.Styles[part], local.Styles[part])
	}
	styles["root"] = semanticstyles.MergeStyle(defaults.Styles["root"], provider.Styles["root"], defaults.Style, p.Styles["root"], local.Styles["root"], p.Style)
	selected := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: semanticstyles.EncodeStyles(styles)}
	return selected, strings.TrimSpace(defaults.Class + " " + p.Class + " " + p.RootClass), nil
}
