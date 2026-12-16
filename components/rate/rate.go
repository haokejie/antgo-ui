package rate

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/ratestyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"math"
	"strconv"
)

type view struct {
	Props                                                                 Props
	ID, Prefix, Theme, StateKey, CSSVar, Hash, Class, CallerClass, Config string
	Attrs, FieldRoot                                                      templ.Attributes
	Disabled, Focused                                                     bool
	Count, TabIndex                                                       int
	Display                                                               protocol.ComputedValue
	Value                                                                 value.Value
	Character                                                             content.Node
	CharacterFn                                                           CharacterFunc
	State                                                                 protocol.SemanticState
}

func numberValue(n float64) protocol.ComputedValue {
	label := strconv.FormatFloat(n, 'g', -1, 64)
	if n == 0 && math.Signbit(n) {
		label = "-0"
	}
	return protocol.ComputedValue{Kind: "number", Number: &label}
}
func defaultNumber(p option.Value[float64]) protocol.ComputedValue {
	n := p.Or(0)
	if n == 0 {
		n = 0
	}
	return numberValue(n)
}
func publicValue(v protocol.ComputedValue) (value.Value, error) {
	var result value.Value
	raw, err := protocol.Marshal("ComputedValue", v)
	if err == nil {
		err = json.Unmarshal(raw, &result)
	}
	return result, err
}
func New(props Props, _ ...templ.Component) templ.Component {
	return newRate(props, nil)
}
func newRate(props Props, source *rendererState) templ.Component {
	frozen := cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(frozen)
		if err := validate(p); err != nil {
			return err
		}
		node, character, err := character(p.Character)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Rate
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		if defaults.Resolve.IsSet() || len(defaults.ClassNames) > 0 || len(defaults.Styles) > 0 {
			return fmt.Errorf("rate: Provider supports Class and Style only")
		}
		if p.Size == "" {
			p.Size, err = configuration.DeclaredSize(ctx)
			if err != nil {
				return err
			}
		}
		if p.Size != "" && p.Size != config.Small && p.Size != config.Medium && p.Size != config.Middle && p.Size != config.Large {
			return fmt.Errorf("rate: invalid Size")
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("rate: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		p.ID, err = control.FieldID(ctx, p.ID)
		if err != nil {
			return err
		}
		resolveValue := p.Value
		if p.Value.IsNull() {
			resolveValue = option.Some(0.0)
		}
		resolveDefault := p.DefaultValue
		if p.DefaultValue.IsNull() {
			resolveDefault = option.Some(0.0)
		}
		if p.Value.IsSet() {
			resolveDefault = option.Value[float64]{}
		}
		_, controlled, binding, err := control.Resolve(ctx, resolveValue, resolveDefault, p.Bind, 0.0)
		if err != nil {
			return err
		}
		valueCodec, err := codec.For[float64]()
		if err != nil {
			return err
		}
		wireValue := protocol.ComputedValue{Kind: "undefined"}
		if p.Value.IsSet() {
			if p.Value.IsNull() {
				wireValue.Kind = "null"
			} else {
				n, _ := p.Value.Get()
				wireValue = numberValue(n)
			}
		}
		if binding != nil {
			valueCodec, wireValue, err = bindingValue(ctx, *binding)
			if err != nil {
				return err
			}
			controlled = wireValue.Kind != "undefined"
		}
		count := p.Count.Or(5)
		off := p.Disabled.Or(settings.ComponentDisabled)
		condition, conditionDisabled, err := control.Condition(ctx, p.DisabledWhen)
		if err != nil {
			return err
		}
		if source == nil && (character != nil || p.CharacterRender != nil) && (!off || p.DisabledWhen.IsSet() || binding != nil) {
			return fmt.Errorf("rate: Go character callbacks require static Disabled with no value binding or DisabledWhen; use NewRenderer or controlled Region rendering")
		}
		disabled := off || conditionDisabled
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "rate", p.PrefixCls)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, p.ID, "rate", p.Key)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		if !zero && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(ratestyles.ID(prefix, hash, settings.CSSVar.Prefix), ratestyles.CSS(prefix, hash, settings.CSSVar.Prefix)); err != nil {
				return err
			}
		}
		state := protocol.SemanticState{Key: "static", ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", defaults.Style, p.Style)}}
		css, err := semanticstyles.OwnedCSSPriority(id, []protocol.SemanticState{state}, 4)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		change, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		hover, err := control.Event(ctx, p.OnHoverChange)
		if err != nil {
			return err
		}
		focus, err := control.Event(ctx, p.OnFocus)
		if err != nil {
			return err
		}
		blur, err := control.Event(ctx, p.OnBlur)
		if err != nil {
			return err
		}
		keyDown, err := control.Event(ctx, p.OnKeyDown)
		if err != nil {
			return err
		}
		enter, err := control.Event(ctx, p.OnMouseEnter)
		if err != nil {
			return err
		}
		leave, err := control.Event(ctx, p.OnMouseLeave)
		if err != nil {
			return err
		}
		wire := protocol.RateConfig{Value: wireValue, DefaultValue: defaultNumber(p.DefaultValue), Controlled: controlled, Binding: binding, ValueCodec: valueCodec, Count: float64(count), AllowHalf: p.AllowHalf, AllowClear: p.AllowClear.Or(true), Keyboard: p.Keyboard.Or(true), Disabled: off, DisabledWhen: condition, AutoFocus: p.AutoFocus, TabIndex: float64(p.TabIndex.Or(0)), Rtl: settings.Direction == config.RTL, CustomRender: p.CharacterRender != nil, HashClass: hash, ZeroRuntime: zero, Semantics: []protocol.SemanticState{state}, Events: events, OnChange: change, OnHoverChange: hover, OnFocus: focus, OnBlur: blur, OnKeyDown: keyDown, OnMouseEnter: enter, OnMouseLeave: leave}
		display := wire.DefaultValue
		if controlled {
			display = wire.Value
		}
		focused := false
		if source != nil {
			if response := source.request; response != nil {
				focused = response.Focused
				disabled = off || response.Disabled
				display = protocol.ComputedValue{Kind: "null"}
				if response.Value != nil {
					display = numberValue(*response.Value)
				}
			}
			renderBinding, e := control.Event(ctx, source.binding)
			if e != nil {
				return e
			}
			if renderBinding == nil {
				return fmt.Errorf("rate: missing renderer binding")
			}
			wire.Renderer = &protocol.RateRendererConfig{Bank: source.bank, Version: source.version, Binding: *renderBinding, Display: display, Focused: focused, Disabled: disabled}
		}
		encoded, err := protocol.Marshal("RateConfig", wire)
		if err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		if source != nil && source.request != nil {
			attrs["data-antgo-rate-rendered"] = "true"
		}
		field := control.FieldRoot(ctx)
		maps.Copy(attrs, control.FieldAttrs(ctx, attrs))
		ctx = control.WithoutField(ctx)
		caller := templ.Classes(p.Class, p.RootClass, defaults.Class).String()
		classes := templ.Classes(prefix, templ.KV(prefix+"-small", p.Size == config.Small), templ.KV(prefix+"-large", p.Size == config.Large), caller, templ.KV(prefix+"-disabled", disabled), templ.KV(prefix+"-rtl", settings.Direction == config.RTL)).String()
		current, err := publicValue(display)
		if err != nil {
			return err
		}
		v := view{Props: p, ID: id, Prefix: prefix, Theme: themeID, StateKey: render.StateKey(p.ID, p.Key), CSSVar: settings.CSSVar.Key, Hash: hash, Class: classes, CallerClass: caller, Config: string(encoded), Attrs: attrs, FieldRoot: field, Disabled: disabled, Focused: focused, Count: count, TabIndex: p.TabIndex.Or(0), Display: display, Value: current, Character: node, CharacterFn: character, State: state}
		scope.Require("rate")
		return template(v).Render(ctx, w)
	})
}
func (v view) star(index int) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		info := CharacterInfo{Value: v.Value, Index: index, Count: v.Count, PrefixCls: v.Prefix + "-star", AllowHalf: v.Props.AllowHalf, Disabled: v.Disabled, Focused: v.Focused}
		character := v.Character
		if v.CharacterFn != nil {
			character = v.CharacterFn(info)
		}
		if err := character.Validate(); err != nil {
			return err
		}
		origin := content.View(starTemplate(v, index, nil, starBody(v, index, character)))
		if v.Props.CharacterRender != nil {
			result := v.Props.CharacterRender(origin, info)
			if err := result.Validate(); err != nil {
				return err
			}
			return contents.Render(result, nil).Render(ctx, w)
		}
		if v.Props.Tooltips == nil {
			return contents.Render(origin, nil).Render(ctx, w)
		}
		var raw any
		if index < len(v.Props.Tooltips) {
			raw = v.Props.Tooltips[index]
		}
		tip, err := tooltipProps(raw)
		if err != nil {
			return err
		}
		if tip.ID == "" {
			tip.ID = v.ID + "-tooltip-" + strconv.Itoa(index)
		}
		tip.RenderTrigger = func(attrs templ.Attributes, body templ.Component) templ.Component {
			return starTemplate(v, index, attrs, body)
		}
		return tooltip.New(tip, starBody(v, index, character)).Render(ctx, w)
	})
}
func (v view) starAttrs(index int, forward templ.Attributes) templ.Attributes {
	attrs := maps.Clone(forward)
	if attrs == nil {
		attrs = templ.Attributes{}
	}
	classes := starClass(v.Prefix+"-star", index, v.Display, v.Props.AllowHalf, v.Focused)
	if forwarded := attrs["class"]; forwarded != nil {
		classes = templ.Classes(forwarded, classes).String()
	}
	attrs["class"] = classes
	attrs["data-antgo-rate-star"] = strconv.Itoa(index)
	attrs["data-antgo-rate-owner"] = v.ID
	if v.Props.CharacterRender == nil && index == v.Count-1 {
		attrs["data-antgo-rate-last"] = "true"
	}
	return attrs
}
func starClass(prefix string, index int, v protocol.ComputedValue, half, focused bool) string {
	n := math.NaN()
	if v.Kind == "null" {
		n = 0
	}
	if v.Kind == "number" && v.Number != nil {
		n, _ = computed.Number(*v.Number)
	}
	star := float64(index + 1)
	classes := []string{prefix}
	if v.Kind == "number" && n == 0 && index == 0 && focused {
		classes = append(classes, prefix+"-focused")
	} else if half && n+0.5 >= star && n < star {
		classes = append(classes, prefix+"-half", prefix+"-active")
		if focused {
			classes = append(classes, prefix+"-focused")
		}
	} else {
		if star <= n {
			classes = append(classes, prefix+"-full")
		} else {
			classes = append(classes, prefix+"-zero")
		}
		if v.Kind == "number" && star == n && focused {
			classes = append(classes, prefix+"-focused")
		}
	}
	return templ.Classes(classes).String()
}
func checked(v protocol.ComputedValue, index int) string {
	if v.Kind == "number" && v.Number != nil {
		n, _ := computed.Number(*v.Number)
		if n > float64(index) {
			return "true"
		}
	}
	return "false"
}
func tabIndex(disabled bool, value int) string {
	if disabled {
		return "-1"
	}
	return strconv.Itoa(value)
}
func characterHalf(ctx context.Context, w io.Writer, index int, half string, node content.Node) error {
	return contents.Render(node, nil).Render(context.WithValue(ctx, roleKey{}, Role{Index: index, Half: half}), w)
}
func defaultCharacter() content.Node { return content.View(icons.Builtin("star", nil)) }

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("rate-static")
		return nil
	})
}
