package statistic

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/skeleton"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/statisticstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"io"
	"maps"
	"math"
	"reflect"
	"slices"
	"strconv"
	"time"
)

var parts = []string{"root", "content", "value", "title", "header", "prefix", "suffix"}

func cloneProps(p Props) Props {
	p.Attrs = maps.Clone(p.Attrs)
	p.Events = slices.Clone(p.Events)
	p.ClassNames = maps.Clone(p.ClassNames)
	p.Style = maps.Clone(p.Style)
	p.ValueStyle = maps.Clone(p.ValueStyle)
	if p.Styles != nil {
		styles := make(semantic.Styles, len(p.Styles))
		for part, style := range p.Styles {
			styles[part] = maps.Clone(style)
		}
		p.Styles = styles
	}
	return p
}

func scalar(v any) (any, protocol.ComputedValue, error) {
	if v == nil {
		return nil, protocol.ComputedValue{Kind: "undefined"}, nil
	}
	if date, ok := v.(time.Time); ok {
		if date.Before(time.UnixMilli(-8640000000000000)) || date.After(time.UnixMilli(8640000000000000)) {
			return nil, protocol.ComputedValue{}, fmt.Errorf("statistic: time exceeds the JavaScript Date range")
		}
		v = float64(date.UnixMilli())
	}
	if dynamic, ok := v.(value.Value); ok {
		raw, err := dynamic.MarshalJSON()
		if err != nil {
			return nil, protocol.ComputedValue{}, err
		}
		wire, err := protocol.Decode[protocol.ComputedValue]("ComputedValue", raw)
		if err != nil {
			return nil, protocol.ComputedValue{}, err
		}
		switch dynamic.Kind() {
		case "undefined":
			return nil, wire, nil
		case "number":
			n, err := dynamic.Float64()
			return n, wire, err
		case "string":
			var text string
			err := dynamic.Decode(&text)
			return text, wire, err
		default:
			return nil, protocol.ComputedValue{}, fmt.Errorf("statistic: Value requires a number or string")
		}
	}
	r := reflect.ValueOf(v)
	if r.Kind() == reflect.String {
		text := r.String()
		raw, err := json.Marshal(text)
		return text, protocol.ComputedValue{Kind: "string", Scalar: raw}, err
	}
	var n float64
	switch r.Kind() {
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n = float64(r.Int())
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		n = float64(r.Uint())
	case reflect.Float32, reflect.Float64:
		n = r.Float()
	default:
		return nil, protocol.ComputedValue{}, fmt.Errorf("statistic: Value requires a number, string, or time.Time")
	}
	text := themeengine.NumberString(n)
	if n == 0 && math.Signbit(n) {
		text = "-0"
	}
	return n, protocol.ComputedValue{Kind: "number", Number: &text}, nil
}

func valueText(v any) string {
	if text, ok := v.(string); ok {
		return text
	}
	if v == nil {
		return "0"
	}
	n := v.(float64)
	if n == 0 {
		return "0"
	}
	if math.IsInf(n, 0) || math.IsNaN(n) {
		return themeengine.NumberString(n)
	}
	return strconv.FormatFloat(n, 'f', -1, 64)
}

func formatter(p Props) (Formatter, error) {
	switch fn := p.Formatter.(type) {
	case nil:
		return nil, nil
	case Formatter:
		return fn, nil
	case func(any) content.Node:
		return Formatter(fn), nil
	case bool:
		if !fn {
			return nil, nil
		}
	case string:
		if fn == "number" || fn == "countdown" {
			return nil, nil
		}
	}
	return nil, fmt.Errorf("statistic: Formatter requires a function, false, number, or countdown")
}

func semanticState(ctx context.Context, p Props, defaults *semantic.Config) (protocol.SemanticState, error) {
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
	for _, slots := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err = semanticstyles.ValidateSlots(slots, parts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	styles := []protocol.SemanticStyle{}
	for _, part := range parts {
		layers := []semantic.Style{}
		if part == "content" {
			layers = append(layers, p.ValueStyle)
		}
		layers = append(layers, defaults.Styles[part], provider.Styles[part])
		if part == "root" {
			layers = append(layers, defaults.Style)
		}
		layers = append(layers, p.Styles[part], local.Styles[part])
		if part == "root" {
			layers = append(layers, p.Style)
		}
		styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
	}
	state := protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames), Styles: styles}
	return state, semanticstyles.Validate([]protocol.SemanticState{state}, parts...)
}

type view struct {
	Props                                                      Props
	ID, Prefix, Theme, CSSVar, Hash, StateKey, Config, Classes string
	Semantics                                                  protocol.SemanticState
	Value                                                      templ.Component
}

func New(props Props, _ ...templ.Component) templ.Component {
	return newStatistic(props, nil, false)
}

func Timer(props TimerProps, _ ...templ.Component) templ.Component {
	return newTimer(props, false)
}

func Countdown(props CountdownProps, _ ...templ.Component) templ.Component {
	return newTimer(TimerProps{Props: props.Props, Type: CountDown, Format: props.Format, OnChange: props.OnChange, OnChangeValue: props.OnChangeValue, OnFinish: props.OnFinish}, true)
}

func newTimer(props TimerProps, legacy bool) templ.Component {
	frozen := props
	frozen.Props = cloneProps(props.Props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := frozen
		if p.Type != CountDown && p.Type != CountUp {
			return fmt.Errorf("statistic: Timer.Type must be countdown or countup")
		}
		if p.Format.IsNull() || p.OnChange.IsSet() && p.OnChangeValue.IsSet() {
			return fmt.Errorf("statistic: invalid Timer format or conflicting change handlers")
		}
		_, wireValue, err := scalar(p.Value)
		if err != nil {
			return err
		}
		changeCodec, err := codec.For[float64]()
		if err != nil {
			return err
		}
		change, err := control.Event(ctx, p.OnChange)
		if err != nil {
			return err
		}
		if p.OnChangeValue.IsSet() {
			changeCodec, err = codec.For[value.Value]()
			if err != nil {
				return err
			}
			change, err = control.Event(ctx, p.OnChangeValue)
			if err != nil {
				return err
			}
		}
		finish, err := control.Event(ctx, p.OnFinish)
		if err != nil {
			return err
		}
		timer := &protocol.StatisticTimerConfig{Value: wireValue, Type: string(p.Type), Format: p.Format.Or("HH:mm:ss"), ChangeCodec: changeCodec, OnChange: change, OnFinish: finish}
		// Timer supplies both functions itself in the pinned implementation.
		p.Formatter, p.ValueRender = nil, nil
		return newStatistic(p.Props, timer, legacy).Render(ctx, w)
	})
}

func newStatistic(props Props, timer *protocol.StatisticTimerConfig, legacy bool) templ.Component {
	frozen := cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		ctx = templ.ClearChildren(ctx)
		p := cloneProps(frozen)
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		var err error
		p.Attrs, err = render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		for _, node := range []content.Node{p.Title, p.Prefix, p.Suffix} {
			if err = node.Validate(); err != nil {
				return err
			}
		}
		if p.DecimalSeparator.IsNull() || p.GroupSeparator.IsNull() || p.Precision.IsNull() {
			return fmt.Errorf("statistic: formatting options cannot be null")
		}
		p.Value, _, err = scalar(p.Value)
		if err != nil {
			return err
		}
		if p.Value == nil {
			p.Value = float64(0)
		}
		p.DecimalSeparator = option.Some(p.DecimalSeparator.Or("."))
		p.GroupSeparator = option.Some(p.GroupSeparator.Or(","))
		fn, err := formatter(p)
		if err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Statistic
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		state, err := semanticState(ctx, p, defaults)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "statistic", p.PrefixCls)
		if err != nil {
			return err
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("statistic: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		id, err := scope.InstanceID(ctx, p.ID, "statistic", p.Key)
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
			if err = scope.RegisterSharedStyle(statisticstyles.ID(prefix, hash, settings.CSSVar.Prefix), statisticstyles.CSS(prefix, hash, settings.CSSVar.Prefix)); err != nil {
				return err
			}
		}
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
		warnings := []protocol.DevWarning{}
		if p.ValueStyle != nil {
			warnings = append(warnings, devwarning.Add(ctx, "Statistic", "deprecated", "`valueStyle` is deprecated. Please use `styles.content` instead.", false)...)
		}
		if legacy {
			warnings = append(warnings, devwarning.Add(ctx, "Countdown", "deprecated", "`<Statistic.Countdown />` is deprecated. Please use `<Statistic.Timer type=\"countdown\" />` instead.", false)...)
		}
		wire := protocol.StatisticConfig{Semantics: []protocol.SemanticState{state}, Events: events, Warnings: warnings, HashClass: hash, ZeroRuntime: zero, Timer: timer}
		encoded, err := protocol.Marshal("StatisticConfig", wire)
		if err != nil {
			return err
		}
		classes := templ.Classes(prefix, templ.KV(prefix+"-rtl", settings.Direction == config.RTL), defaults.Class, p.Class, p.RootClass, state.ClassNames["root"]).String()
		v := view{Props: p, ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, StateKey: render.StateKey(p.ID, p.Key), Config: string(encoded), Classes: classes, Semantics: state}
		valueNode := content.View(valueTemplate(v, fn, timer != nil))
		if p.ValueRender != nil {
			valueNode = p.ValueRender(valueNode)
			if err = valueNode.Validate(); err != nil {
				return err
			}
		}
		v.Value = contents.Render(valueNode, nil)
		scope.Require("statistic")
		return template(v, skeleton.New(skeleton.Props{Loading: option.Some(p.Loading), Paragraph: false, Active: true, Class: prefix + "-skeleton"}, contentTemplate(v))).Render(ctx, w)
	})
}

func valueBody(v view, fn Formatter, timer bool) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if timer {
			_, err := io.WriteString(w, "-")
			return err
		}
		if fn != nil {
			node := fn(v.Props.Value)
			if err := node.Validate(); err != nil {
				return err
			}
			return contents.Render(node, nil).Render(ctx, w)
		}
		formatted, err := formatNumber(valueText(v.Props.Value), v.Props.DecimalSeparator.Or("."), v.Props.GroupSeparator.Or(","), v.Props.Precision)
		if err != nil {
			return err
		}
		return numberTemplate(v.Prefix, formatted).Render(ctx, w)
	})
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("statistic-static")
		return nil
	})
}
