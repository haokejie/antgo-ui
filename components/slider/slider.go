package slider

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/sliderstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"sort"
	"strings"
)

type view struct {
	ID, Prefix, Theme, Hash, CSSVar, Base, Class, StateKey, Config, SemanticKey string
	Attrs, Field                                                                templ.Attributes
	Body, Inactive                                                              templ.Component
}

func optionBool(v bool) option.Value[bool] { return option.Some(v) }
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		s, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		s.Require("slider-static")
		return nil
	})
}
func New[T any](props Props[T]) templ.Component {
	frozen := clone(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(frozen)
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("slider: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Slider
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		requested, err := control.FieldID(ctx, p.ID)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, requested, "slider", p.Key)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "slider", p.PrefixCls)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		if _, err = configuration.TokenConsumer(ctx, "Slider"); err != nil {
			return err
		}
		min, err := numericOption("Min", p.Min, 0)
		if err != nil {
			return err
		}
		max, err := numericOption("Max", p.Max, 100)
		if err != nil {
			return err
		}
		step := any(float64(1))
		stepWire := number(1)
		if p.Step.IsNull() {
			step = nil
			stepWire = protocol.ComputedValue{Kind: "null"}
		} else if n, ok := p.Step.Get(); ok {
			if !finite(n) {
				return fmt.Errorf("slider: Step must be finite")
			}
			if n > 0 {
				step = n
				stepWire = number(n)
			}
		}
		rangeEnabled, r, err := rangeValue(p.Range)
		if err != nil {
			return err
		}
		for _, entry := range []struct {
			name  string
			value option.Value[float64]
		}{{"Count", p.Count}, {"Range.MinCount", r.MinCount}, {"Range.MaxCount", r.MaxCount}, {"StartPoint", p.StartPoint}} {
			if entry.value.IsNull() {
				return fmt.Errorf("slider: %s cannot be null", entry.name)
			}
			if n, ok := entry.value.Get(); ok && !finite(n) {
				return fmt.Errorf("slider: %s must be finite", entry.name)
			}
		}
		vertical := p.Vertical.Or(false)
		if p.Orientation != "" {
			if p.Orientation != Horizontal && p.Orientation != Vertical {
				return fmt.Errorf("slider: invalid Orientation")
			}
			vertical = p.Orientation == Vertical
		}
		reverse := p.Reverse
		if settings.Direction == "rtl" && !vertical {
			reverse = !reverse
		}
		disabled, err := disabledValue(p.Disabled, settings.ComponentDisabled)
		if err != nil {
			return err
		}
		var handleConditions []protocol.Condition
		if len(p.HandleDisabledWhen) > 0 {
			if p.Disabled != nil || !rangeEnabled || p.ResolveSemantic != nil || defaults.Resolve.IsSet() {
				return fmt.Errorf("slider: HandleDisabledWhen requires Range without Disabled or Go semantic callbacks")
			}
			flags := make([]bool, len(p.HandleDisabledWhen))
			for i, test := range p.HandleDisabledWhen {
				condition, initial, err := control.Condition(ctx, test)
				if err != nil {
					return err
				}
				if condition == nil {
					return fmt.Errorf("slider: missing HandleDisabledWhen condition %d", i)
				}
				handleConditions = append(handleConditions, *condition)
				flags[i] = initial
			}
			if !settings.ComponentDisabled {
				disabled = flags
			}
		}
		condition, off, err := control.Condition(ctx, p.DisabledWhen)
		if err != nil {
			return err
		}
		for _, n := range []bool{p.AllowCross.IsNull(), p.Included.IsNull(), p.Keyboard.IsNull(), p.Track.IsNull(), p.Vertical.IsNull(), p.AriaRequired.IsNull()} {
			if n {
				return fmt.Errorf("slider: boolean options cannot be null")
			}
		}
		push := protocol.ComputedValue{Kind: "boolean", Scalar: json.RawMessage("false")}
		switch v := p.Pushable.(type) {
		case nil:
		case bool:
			if v {
				push = stepWire
			}
		case float64:
			if !finite(v) {
				return fmt.Errorf("slider: Pushable must be finite")
			}
			if v >= 0 {
				push = number(v)
			}
		case int:
			if v >= 0 {
				push = number(float64(v))
			}
		default:
			return fmt.Errorf("slider: Pushable requires bool or number")
		}
		rawProps := clone(p)
		states, err := semanticStates(ctx, rawProps, defaults, disabled, vertical)
		if err != nil {
			return err
		}
		state := states[0]
		initialDisabled := disabled
		if off {
			initialDisabled = true
			state = states[1]
		}
		var zero T
		expected, err := codec.For[T]()
		if err != nil {
			return err
		}
		v, d := p.Value, p.DefaultValue
		if v.IsNull() {
			v = option.Some(zero)
		}
		if d.IsNull() {
			d = option.Some(zero)
		}
		selected, controlled, binding, err := control.Resolve(ctx, v, d, p.Bind, zero)
		if err != nil {
			return err
		}
		changeCodec, raw, err := codec.Encode(selected)
		if err != nil {
			return err
		}
		valueCodec := changeCodec
		if err = valueShape(changeCodec, rangeEnabled); err != nil {
			return err
		}
		if p.Value.IsNull() || p.DefaultValue.IsNull() {
			raw = nullRaw(changeCodec)
		}
		if binding != nil {
			model, e := scope.Model(binding.Model)
			if e != nil {
				return e
			}
			data, e := codec.Data(model.Codec, model.Initial)
			if e != nil {
				return e
			}
			path := make([]any, len(binding.Path))
			for i, part := range binding.Path {
				if e = json.Unmarshal(part, &path[i]); e != nil {
					return e
				}
			}
			actual, data, present, e := codec.At(model.Codec, data, path)
			if e != nil {
				return e
			}
			if !codec.BindingCompatible(actual, expected) {
				return fmt.Errorf("slider: binding codec mismatch")
			}
			valueCodec = actual
			if present {
				raw, e = json.Marshal(data)
				if e != nil {
					return e
				}
			} else {
				raw = nil
			}
		}
		if !controlled && !p.DefaultValue.IsSet() {
			raw = nil
		}
		handleStyles, err := styles(p.HandleStyle)
		if err != nil {
			return err
		}
		trackStyles, err := styles(p.TrackStyle)
		if err != nil {
			return err
		}
		ariaText, err := expressions(p.AriaValueTextFormatterForHandle)
		if err != nil {
			return err
		}
		tab, err := indexed(p.TabIndex, "number", float64(0))
		if err != nil {
			return err
		}
		ariaLabel, err := indexed(p.AriaLabelForHandle, "string", nil)
		if err != nil {
			return err
		}
		ariaLabelled, err := indexed(p.AriaLabelledByForHandle, "string", nil)
		if err != nil {
			return err
		}
		ariaDescribed, err := indexed(p.AriaDescribedByForHandle, "string", nil)
		if err != nil {
			return err
		}
		marks := []map[string]any{}
		labels := []content.Node{}
		seen := map[float64]Mark{}
		for _, m := range p.Marks {
			if !finite(m.Value) {
				return fmt.Errorf("slider: Mark.Value must be finite")
			}
			if err = m.Label.Validate(); err != nil {
				return err
			}
			seen[m.Value] = m
		}
		keys := []float64{}
		for n := range seen {
			keys = append(keys, n)
		}
		sort.Float64s(keys)
		for _, n := range keys {
			m := seen[n]
			if !m.Label.Truthy() && m.Label.Kind() != "number" {
				continue
			}
			marks = append(marks, map[string]any{"value": m.Value, "style": semanticstyles.OrderedStyle("", m.Style)})
			labels = append(labels, m.Label)
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		_, singleAria := p.AriaValueTextFormatterForHandle.(expr.Expression)
		wire := map[string]any{"rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "valueCodec": valueCodec, "changeCodec": changeCodec, "controlled": controlled, "min": min, "max": max, "step": stepWire, "range": rangeEnabled, "editable": r.Editable, "draggableTrack": r.DraggableTrack && !r.Editable && step != nil, "minCount": r.MinCount.Or(0), "disabled": disabled, "allowCross": p.AllowCross.Or(true), "included": p.Included.Or(true), "keyboard": p.Keyboard.Or(true), "track": p.Track.Or(true), "reverse": reverse, "vertical": vertical, "rtl": settings.Direction == "rtl", "dots": p.Dots, "autoFocus": p.AutoFocus, "pushable": push, "marks": marks, "handleStyles": handleStyles, "trackStyles": trackStyles, "railStyle": semanticstyles.OrderedStyle("rail", p.RailStyle), "dotStyles": []any{}, "tabIndex": tab, "ariaLabel": ariaLabel, "ariaLabelledBy": ariaLabelled, "ariaValueText": ariaText, "ariaValueTextSingle": singleAria, "semantics": states, "events": events, "tooltipEnabled": true, "tooltipActiveHandle": rangeEnabled}
		if raw != nil {
			if controlled {
				wire["value"] = raw
			} else {
				wire["defaultValue"] = raw
			}
		}
		if binding != nil {
			wire["binding"] = binding
		}
		if condition != nil {
			wire["disabledWhen"] = condition
		}
		if len(handleConditions) > 0 {
			wire["handleDisabledWhen"] = handleConditions
		}
		for name, v := range map[string]option.Value[float64]{"count": p.Count, "maxCount": r.MaxCount, "startPoint": p.StartPoint} {
			if n, ok := v.Get(); ok {
				wire[name] = n
			}
		}
		if ariaDescribed != nil {
			wire["ariaDescribedBy"] = ariaDescribed
		}
		if n, ok := p.AriaRequired.Get(); ok {
			wire["ariaRequired"] = n
		}
		for name, b := range map[string]event.Binding[Change[T]]{"onBeforeChange": p.OnBeforeChange, "onChange": p.OnChange, "onAfterChange": p.OnAfterChange, "onChangeComplete": p.OnChangeComplete} {
			entry, e := control.Event(ctx, b)
			if e != nil {
				return e
			}
			if entry != nil {
				wire[name] = entry
			}
		}
		for name, b := range map[string]event.Binding[event.DOMEvent]{"onFocus": p.OnFocus, "onBlur": p.OnBlur} {
			entry, e := control.Event(ctx, b)
			if e != nil {
				return e
			}
			if entry != nil {
				wire[name] = entry
			}
		}
		if p.Tooltip != nil {
			if p.Tooltip.Formatter.IsNull() {
				wire["tooltipEnabled"] = false
			} else if formatter, ok := p.Tooltip.Formatter.Get(); ok {
				q, encodeErr := expression(formatter)
				if encodeErr != nil {
					return encodeErr
				}
				wire["tooltipFormatter"] = q
			}
			if open, ok := p.Tooltip.Open.Get(); ok {
				wire["tooltipOpen"] = open
				wire["tooltipActiveHandle"] = rangeEnabled && !open
			}
		}
		initial := map[string]any{"id": id, "options": wire, "disabled": initialDisabled, "state": state}
		canBuild := p.DotStyle == nil && p.ActiveDotStyle == nil && len(control.FieldRoot(ctx)) == 0
		mode, err := render.ResolveMode(p.RenderMode, settings.RenderMode, render.BrowserIf(canBuild))
		if err != nil {
			return fmt.Errorf("slider: %w (dot styles and Form field attributes require Server)", err)
		}
		initialOff, _ := initialDisabled.(bool)
		plan := sliderLayout{Disabled: initialOff}
		if mode == rendering.Server {
			plan, err = evaluate(ctx, initial)
			if err != nil {
				return err
			}
		} else {
			// The handle geometry belongs to the browser, but the server already
			// knows the root's size, margins and flex placement.
			for _, style := range state.Styles {
				if style.Part != "root" {
					continue
				}
				shell := protocol.SemanticState{Key: state.Key, Styles: []protocol.SemanticStyle{style}}
				plan.CSS, err = semanticstyles.OwnedCSSPriority(id, []protocol.SemanticState{shell}, 8)
				if err != nil {
					return err
				}
				break
			}
		}
		dotStyles := []map[string]any{}
		for _, dot := range plan.Dots {
			normal, e := dotStyle(p.DotStyle, dot.Value)
			if e != nil {
				return e
			}
			active, e := dotStyle(p.ActiveDotStyle, dot.Value)
			if e != nil {
				return e
			}
			dotStyles = append(dotStyles, map[string]any{"value": dot.Value, "normal": normal, "active": active})
		}
		wire["dotStyles"] = dotStyles
		if len(dotStyles) > 0 {
			plan, err = evaluate(ctx, initial)
			if err != nil {
				return err
			}
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, plan.CSS); err != nil {
			return err
		}
		resolved, err := configuration.CurrentStyle(ctx)
		if err != nil {
			return err
		}
		hash := resolved.Hash
		zeroRuntime := resolved.ZeroRuntime
		wire["hashClass"], wire["zeroRuntime"] = hash, zeroRuntime
		if !zeroRuntime && render.FragmentID(ctx) == "" {
			if err = scope.RequireSharedStyle(sliderstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), func() string {
				return sliderstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)
			}); err != nil {
				return err
			}
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if err = render.Attributes(attrs, "id", "class", "style"); err != nil {
			return err
		}
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		attrs["data-antgo-render-mode"] = string(mode)
		encoded, err := protocol.Marshal("SliderConfig", wire)
		if err != nil {
			return err
		}
		base := strings.Join(nonempty(prefix, p.Class, defaults.Class, p.RootClass), " ")
		classes := []string{base, hash, settings.CSSVar.Key, state.ClassNames["root"]}
		if vertical {
			classes = append(classes, prefix+"-vertical")
		} else {
			classes = append(classes, prefix+"-horizontal")
		}
		if len(labels) > 0 {
			classes = append(classes, prefix+"-with-marks")
		}
		if plan.Disabled {
			classes = append(classes, prefix+"-disabled")
		}
		if settings.Direction == "rtl" {
			classes = append(classes, prefix+"-rtl")
		}
		vview := view{ID: id, Prefix: prefix, Theme: themeID, Hash: hash, CSSVar: settings.CSSVar.Key, Base: base, Class: strings.Join(nonempty(classes...), " "), StateKey: render.StateKey(id, p.Key), SemanticKey: state.Key, Config: string(encoded), Attrs: attrs, Field: control.FieldRoot(ctx)}
		body, inactive, err := renderBody(ctx, p, vview, state, plan, wire, labels, control.FieldAttrs(ctx, attrs))
		if err != nil {
			return err
		}
		vview.Body, vview.Inactive = body, inactive
		scope.Require("slider")
		return rootTemplate(vview).Render(control.WithoutField(ctx), w)
	})
}
func valueShape(c protocol.Codec, rangeEnabled bool) error {
	if c.Kind == "value" {
		return nil
	}
	if rangeEnabled {
		if c.Kind == "array" && c.Items != nil && c.Items.Kind == "number" {
			return nil
		}
	} else if c.Kind == "number" {
		return nil
	}
	return fmt.Errorf("slider: value type must match single number or range []number (or value.Value)")
}
func nonempty(values ...string) []string {
	out := []string{}
	for _, v := range values {
		if v != "" {
			out = append(out, v)
		}
	}
	return out
}
func div(class string, attrs templ.Attributes, children ...templ.Component) templ.Component {
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	attrs["class"] = strings.TrimSpace(class)
	return element.HTML("div")(attrs, render.Group(children...))
}
func markBody(node content.Node) templ.Component { return contents.Render(node, nil) }
func indexPart(id, part string) templ.Attributes {
	return templ.Attributes{"data-antgo-semantic-part": part, "data-antgo-semantic-part-owner": id, "data-antgo-slider-owner": id}
}
func indexNumber(raw any, index int) any {
	switch values := raw.(type) {
	case []any:
		if index < len(values) {
			return values[index]
		}
		return nil
	default:
		return raw
	}
}
func numericText(n float64) string { return themeengine.NumberString(n) }
