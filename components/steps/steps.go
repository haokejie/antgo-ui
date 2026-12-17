package steps

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/gridcontext"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/stepsstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/stepscontext"
	"github.com/haokejie/antgo-ui/internal/stepseval"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
	"math"
	"strings"
)

func input(p Props, current float64) protocol.StepPlanInput {
	items := make([]protocol.StepPlanSource, len(p.Items))
	for i, item := range p.Items {
		items[i] = protocol.StepPlanSource{Status: string(item.Status)}
	}
	progressDot := false
	switch dot := p.ProgressDot.(type) {
	case bool:
		progressDot = dot
	case ProgressDotRender:
		progressDot = dot != nil
	}
	return protocol.StepPlanInput{Items: items, Current: current, Initial: p.Initial, Type: string(p.Type), Orientation: string(p.Orientation), Direction: string(p.Direction), TitlePlacement: string(p.TitlePlacement), LabelPlacement: string(p.LabelPlacement), Status: string(p.Status), ProgressDot: progressDot, Responsive: p.Responsive.Or(true), Percent: numberPointer(p.Percent), MaxCount: numberPointer(p.MaxCount)}
}

func numberPointer(value option.Value[float64]) *float64 {
	if n, ok := value.Get(); ok {
		return &n
	}
	return nil
}

func keyValue(value key.Value) (protocol.ComputedValue, error) {
	if !value.IsSet() {
		return protocol.ComputedValue{Kind: "undefined"}, nil
	}
	var pair []string
	if err := json.Unmarshal([]byte(value.Canonical()), &pair); err != nil {
		return protocol.ComputedValue{}, err
	}
	if len(pair) != 2 {
		return protocol.ComputedValue{}, fmt.Errorf("steps: invalid item key")
	}
	if pair[0] == "number" {
		return protocol.ComputedValue{Kind: "number", Number: &pair[1]}, nil
	}
	raw, err := json.Marshal(pair[1])
	return protocol.ComputedValue{Kind: "string", Scalar: raw}, err
}

func sourceKey(value key.Value, index int) (string, error) {
	if !value.IsSet() {
		return themeengine.NumberString(float64(index)), nil
	}
	var pair []string
	if err := json.Unmarshal([]byte(value.Canonical()), &pair); err != nil {
		return "", err
	}
	if len(pair) != 2 {
		return "", fmt.Errorf("steps: invalid item key")
	}
	return pair[1], nil
}

func warnings(ctx context.Context, p Props) []protocol.DevWarning {
	result := []protocol.DevWarning{}
	deprecated := func(old, next string) {
		result = append(result, devwarning.Add(ctx, "Steps", "deprecated", "`"+old+"` is deprecated. Please use `"+next+"` instead.", false)...)
	}
	if p.Size == "default" {
		deprecated(`size="default"`, `size="medium"`)
	}
	if p.LabelPlacement != "" {
		deprecated("labelPlacement", "titlePlacement")
	}
	if p.Direction != "" {
		deprecated("direction", "orientation")
	}
	if dot, ok := p.ProgressDot.(bool); ok && dot {
		deprecated("progressDot", `type="dot"`)
	} else if dot, ok := p.ProgressDot.(ProgressDotRender); ok && dot != nil {
		deprecated("progressDot", `type="dot"`)
	}
	for _, item := range p.Items {
		if item.Description.Truthy() {
			deprecated("items.description", "items.content")
			break
		}
	}
	if count, ok := p.MaxCount.Get(); ok && count < 3 {
		result = append(result, devwarning.Add(ctx, "Steps", "usage", "`maxCount` should be greater than or equal to 3.", true)...)
	}
	return result
}

func queries(token map[string]any) (map[string]string, error) {
	if err := gridcontext.ValidateBreakpoints(token); err != nil {
		return nil, err
	}
	result := map[string]string{}
	for _, point := range gridcontext.Points() {
		name, kind := "screen"+strings.ToUpper(point), "min"
		if point == "xs" {
			name, kind = "screenXSMax", "max"
		}
		value, _, err := semanticstyles.Scalar(token[name], "px")
		if err != nil {
			return nil, err
		}
		result[point] = "(" + kind + "-width: " + value + ")"
	}
	return result, nil
}

func normalizedSemanticProps(p Props, plan protocol.StepsPlan, current float64, size config.Size) Props {
	p = cloneProps(p)
	if p.Variant == "" {
		p.Variant = config.Filled
	}
	p.Size = size
	p.Type = Type(plan.Type)
	p.Orientation = Orientation(plan.Orientation)
	p.TitlePlacement = Placement(plan.TitlePlacement)
	p.Current = option.Some(current)
	p.Responsive = option.Some(p.Responsive.Or(true))
	p.Percent = option.Value[float64]{}
	if plan.Percent != nil {
		p.Percent = option.Some(*plan.Percent)
	}
	return p
}

func New(props Props, _ ...templ.Component) templ.Component {
	frozen := cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(frozen)
		if err := validate(p); err != nil {
			return err
		}
		var err error
		p.Attrs, err = render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		for i := range p.Items {
			p.Items[i].Attrs, err = render.NativeAttributes(p.Items[i].Attrs)
			if err != nil {
				return err
			}
		}
		frame := stepscontext.Current(ctx)
		if err = stepscontext.Validate(frame); err != nil {
			return err
		}
		if frame == nil {
			frame = &stepscontext.Frame{RootTag: "div", ItemTag: "div", Component: "steps"}
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Steps
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		if frame.SuppressProviderSemantic {
			defaults = &semantic.Config{Class: defaults.Class, Style: maps.Clone(defaults.Style)}
		}
		legacy, hasLegacy := p.ProgressDot.(ProgressDotRender)
		legacyCallback := hasLegacy && legacy != nil
		if (p.Bind.IsSet() || p.BindItemCount.IsSet()) && (p.IconRender != nil || legacyCallback || p.ResolveSemantic != nil || defaults.Resolve.IsSet()) {
			return fmt.Errorf("steps: local Bind cannot execute Go render or semantic callbacks; use Current with a Go Region render")
		}
		current, binding, valueCodec, err := currentValue(ctx, p)
		if err != nil {
			return err
		}
		planInput := input(p, current)
		activeInput := planInput
		var itemCountBinding *protocol.ValueBinding
		if p.BindItemCount.IsSet() {
			raw, n, err := p.BindItemCount.Source(ctx)
			if err != nil {
				return err
			}
			count, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
			if err != nil {
				return err
			}
			if err = control.ValidateNumberBinding(ctx, &count, "steps"); err != nil {
				return err
			}
			if n < 0 || n > float64(len(p.Items)) || math.Trunc(n) != n {
				return fmt.Errorf("steps: BindItemCount must be an integer between 0 and %d", len(p.Items))
			}
			itemCountBinding = &count
			activeInput.Items = planInput.Items[:int(n)]
		}
		plan, err := stepseval.Plan(ctx, activeInput)
		if err != nil {
			return err
		}
		xsInput := activeInput
		xsInput.Xs = true
		xsPlan, err := stepseval.Plan(ctx, xsInput)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "steps", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("steps: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		id, err := scope.InstanceID(ctx, p.ID, frame.Component, p.Key)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		size := p.Size
		if size == "" {
			size, err = configuration.DeclaredSize(ctx)
			if err != nil {
				return err
			}
		}
		if p.Variant == "" {
			value, _ := variantcontext.Supported(ctx, string(settings.StepsVariant), settings.Variant, "filled", "outlined")
			p.Variant = config.Variant(value)
		}
		variant := p.Variant
		ordinary := semantic.Style{privateVariable(settings.PrefixCls, "items-offset"): themeengine.NumberString(p.Offset)}
		states := []protocol.SemanticState{}
		seen := map[string]bool{}
		for _, layout := range []protocol.StepsPlan{plan, xsPlan} {
			if seen[layout.Orientation] {
				continue
			}
			seen[layout.Orientation] = true
			state, err := semanticState(ctx, normalizedSemanticProps(p, layout, current, size), defaults, layout.Orientation, ordinary)
			if err != nil {
				return err
			}
			states = append(states, state)
		}
		css, err := semanticstyles.OwnedCSSPriority(id, states, ownerWeight)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		if !zero && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(stepsstyles.ID(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls), stepsstyles.CSS(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls)); err != nil {
				return err
			}
		}
		media, err := queries(resolved.Token)
		if err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		onChange, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		wireItems := make([]protocol.StepsItem, len(p.Items))
		for i, item := range p.Items {
			key, err := keyValue(item.Key)
			if err != nil {
				return err
			}
			click, err := control.Event(ctx, item.OnClick)
			if err != nil {
				return err
			}
			listeners, err := control.DOMEvents(ctx, item.Events)
			if err != nil {
				return err
			}
			wireItems[i] = protocol.StepsItem{Key: key, Disabled: item.Disabled, IconRenderable: item.Icon.Renderable(), ContentTruthy: itemContent(item).Truthy(), OnClick: click, Events: listeners}
		}
		base := templ.Classes(prefix, prefix+"-"+plan.Orientation, prefix+"-title-"+plan.TitlePlacement, defaults.Class, prefix+"-"+string(variant), templ.KV(prefix+"-"+plan.Type, plan.Type != "" && plan.Type != string(Dot)), templ.KV(prefix+"-dot", plan.Type == string(Dot) || plan.Type == string(Inline)), templ.KV(prefix+"-rtl", settings.Direction == config.RTL), templ.KV(prefix+"-ellipsis", p.Ellipsis), templ.KV(prefix+"-max-count", plan.CanApplyMaxCount), templ.KV(prefix+"-with-progress", plan.Percent != nil), templ.KV(prefix+"-small", size == config.Small), p.Class, p.RootClass).String()
		v := view{ID: id, Prefix: prefix, RootPrefix: settings.PrefixCls, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, StateKey: render.StateKey(p.ID, p.Key), BaseClass: base, CallerClass: templ.Classes(defaults.Class, p.Class, p.RootClass).String(), RootTag: frame.RootTag, ItemTag: frame.ItemTag, Component: frame.Component, Type: plan.Type, Orientation: plan.Orientation, TitlePlacement: plan.TitlePlacement, Attrs: p.Attrs, Semantics: states[0], SemanticStates: states, Percent: plan.Percent, Items: make([]itemView, len(p.Items)+2), RailFollowPrevStatus: frame.RailFollowPrevStatus}
		for i, item := range p.Items {
			v.Items[i] = itemView{Item: cloneItem(item), Source: i, EllipsisSlot: -1, Index: p.Initial + float64(i), Last: i == len(p.Items)-1, Status: string(Wait), NextStatus: string(Wait), Clickable: !item.Disabled && (binding != nil || onChange != nil || wireItems[i].OnClick != nil)}
			if item.SubTitle.Kind() == "text" {
				text := item.SubTitle.TextValue()
				v.Items[i].SubTitle = &text
			}
		}
		for slot := range 2 {
			v.Items[len(p.Items)+slot] = itemView{Item: Item{Title: content.Text(""), Icon: content.View(icons.Builtin("ellipsis", nil)), Disabled: true, Class: prefix + "-item-ellipsis"}, Source: -slot - 1, EllipsisSlot: slot, Status: string(Wait), NextStatus: string(Wait)}
		}
		visible := map[int]bool{}
		gap := 0
		for _, entry := range plan.Display {
			slot := int(entry.SourceIndex)
			if entry.SourceIndex < 0 {
				if gap >= 2 {
					return fmt.Errorf("steps: too many collapsed ranges")
				}
				slot = len(p.Items) + gap
				gap++
				previous, next := int(entry.PreviousIndex), int(entry.NextIndex)
				if entry.PreviousIndex != float64(previous) || entry.NextIndex != float64(next) || previous < 0 || next >= len(p.Items) || previous >= next {
					return fmt.Errorf("steps: invalid collapsed range")
				}
				previousKey, err := sourceKey(p.Items[previous].Key, previous)
				if err != nil {
					return err
				}
				nextKey, err := sourceKey(p.Items[next].Key, next)
				if err != nil {
					return err
				}
				v.Items[slot].Item.Key = key.String("ellipsis-" + previousKey + "-" + nextKey)
			} else if math.Trunc(entry.SourceIndex) != entry.SourceIndex || slot < 0 || slot >= len(p.Items) {
				return fmt.Errorf("steps: invalid planned source index")
			} else if plan.CanApplyMaxCount && !v.Items[slot].Item.Key.IsSet() {
				v.Items[slot].Item.Key = key.Int(int64(slot))
			}
			v.Items[slot].Index, v.Items[slot].Active, v.Items[slot].Status, v.Items[slot].NextStatus = entry.Index, entry.Active, entry.Status, entry.NextStatus
			v.Items[slot].PreviousIndex, v.Items[slot].NextIndex = entry.PreviousIndex, entry.NextIndex
			v.Display = append(v.Display, slot)
			visible[slot] = true
		}
		for slot := range v.Items {
			icon, custom, err := prepareIcon(p, v, slot, visible[slot])
			if err != nil {
				return err
			}
			v.Items[slot].Icon, v.Items[slot].CustomIcon = icon, custom
			if slot < len(wireItems) {
				wireItems[slot].CustomIcon = custom
			}
			if !visible[slot] {
				v.Hidden = append(v.Hidden, slot)
			}
		}
		var componentPrefix *string
		if frame.ComponentPrefix != "" {
			componentPrefix = &frame.ComponentPrefix
		}
		wire := protocol.StepsConfig{ItemCountBinding: itemCountBinding, Input: planInput, Binding: binding, ValueCodec: valueCodec, Items: wireItems, RootPrefix: settings.PrefixCls, RootTag: frame.RootTag, ItemTag: frame.ItemTag, Component: frame.Component, ComponentPrefix: componentPrefix, RailFollowPrevStatus: frame.RailFollowPrevStatus, Variant: string(variant), Size: string(size), Offset: p.Offset, Ellipsis: p.Ellipsis, Queries: media, HashClass: hash, ZeroRuntime: zero, Semantics: states, Events: events, OnChange: onChange, Warnings: append(warnings(ctx, p), frame.Warnings...)}
		encoded, err := protocol.Marshal("StepsConfig", wire)
		if err != nil {
			return err
		}
		v.Config = string(encoded)
		scope.Require("steps")
		scope.Require(frame.Component)
		childrenFrame := stepscontext.Clone(frame)
		childrenFrame.Component = "steps"
		childrenFrame.ComponentPrefix = ""
		childrenFrame.Warnings = nil
		childrenFrame.OrderedStyles = nil
		return template(v).Render(stepscontext.With(ctx, childrenFrame), w)
	})
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("steps-static")
		return nil
	})
}
