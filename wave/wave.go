// Package wave describes capture triggers and managed, frame-time visual effects.
package wave

import (
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"time"
)

type Trigger string

const (
	Click       Trigger = "click"
	MouseDown   Trigger = "mousedown"
	MouseUp     Trigger = "mouseup"
	PointerDown Trigger = "pointerdown"
	PointerUp   Trigger = "pointerup"
)

// Config replaces the entire inherited Wave object when supplied. A nil
// ShowEffect uses the native-style default; an empty Effect intentionally draws nothing.
type Config struct {
	Disabled    bool
	TriggerType Trigger
	ShowEffect  *Effect
}

// Effect is evaluated at the actual trigger frame using current node/event/token
// information. It is data, not a Go callback pretending to execute in the browser.
type Effect struct{ Layers []Layer }
type Layer struct {
	Class, Text  string
	Style        semantic.Style
	Styles       map[string]expr.Expression
	Keyframes    []Keyframe
	When         expr.Expression
	Duration     time.Duration
	DurationExpr expr.Expression
	Delay        time.Duration
	DelayExpr    expr.Expression
	Easing       string
	EasingExpr   expr.Expression
	Iterations   int
	Loop         bool
}
type Keyframe struct {
	Offset float64
	Style  semantic.Style
	Styles map[string]expr.Expression
}

func Info(name string) expr.Expression  { return expr.Get(expr.Value(), expr.Literal(name)) }
func Token(name string) expr.Expression { return expr.Get(Info("token"), expr.Literal(name)) }
func Node(name string) expr.Expression  { return expr.Get(Info("node"), expr.Literal(name)) }
func Event(name string) expr.Expression { return expr.Get(Info("event"), expr.Literal(name)) }
func Pixels(value expr.Expression) expr.Expression {
	return expr.Call("concat", expr.String(value), expr.Literal("px"))
}

// Set changes one provider's Wave object and recomputes inherited settings.
func Set(scope string, value Config) event.Action { return event.NewCommand("wave.set", scope, value) }
func expression(value expr.Expression) (*protocol.Expression, error) {
	raw, err := value.JSON(false)
	if err != nil || raw == nil {
		return nil, err
	}
	result, err := protocol.Decode[protocol.Expression]("Expression", raw)
	return &result, err
}
func styles(values map[string]expr.Expression) (map[string]protocol.Expression, error) {
	result := map[string]protocol.Expression{}
	for name, value := range values {
		if err := semanticstyles.ValidateProperty(name); err != nil {
			return nil, err
		}
		item, err := expression(value)
		if err != nil {
			return nil, err
		}
		if item == nil {
			return nil, fmt.Errorf("wave: unset style expression %s", name)
		}
		result[name] = *item
	}
	return result, nil
}
func timing(value time.Duration, dynamic expr.Expression) (protocol.Expression, error) {
	if value < 0 {
		return protocol.Expression{}, fmt.Errorf("wave: negative timing")
	}
	if dynamic.IsSet() && value != 0 {
		return protocol.Expression{}, fmt.Errorf("wave: static and expression timing conflict")
	}
	if !dynamic.IsSet() {
		dynamic = expr.Literal(float64(value) / float64(time.Millisecond))
	}
	result, err := expression(dynamic)
	if err != nil {
		return protocol.Expression{}, err
	}
	return *result, nil
}
func (c Config) MarshalJSON() ([]byte, error) {
	trigger := string(c.TriggerType)
	if trigger == "" {
		trigger = string(Click)
	}
	result := protocol.WaveConfig{Disabled: c.Disabled, TriggerType: trigger}
	if c.ShowEffect != nil {
		effect := &protocol.WaveEffect{Layers: []protocol.WaveLayer{}}
		for _, layer := range c.ShowEffect.Layers {
			if err := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"root": layer.Style}}, "root"); err != nil {
				return nil, err
			}
			dynamic, err := styles(layer.Styles)
			if err != nil {
				return nil, err
			}
			duration, err := timing(layer.Duration, layer.DurationExpr)
			if err != nil {
				return nil, err
			}
			delay, err := timing(layer.Delay, layer.DelayExpr)
			if err != nil {
				return nil, err
			}
			easing := layer.EasingExpr
			if easing.IsSet() && layer.Easing != "" {
				return nil, fmt.Errorf("wave: static and expression easing conflict")
			}
			if !easing.IsSet() {
				text := layer.Easing
				if text == "" {
					text = "linear"
				}
				easing = expr.Literal(text)
			}
			ease, err := expression(easing)
			if err != nil {
				return nil, err
			}
			when, err := expression(layer.When)
			if err != nil {
				return nil, err
			}
			iterations := layer.Iterations
			if iterations == 0 {
				iterations = 1
			}
			if iterations < 1 {
				return nil, fmt.Errorf("wave: invalid iterations")
			}
			frames := []protocol.WaveKeyframe{}
			last := -1.0
			for _, frame := range layer.Keyframes {
				if frame.Offset < 0 || frame.Offset > 1 || frame.Offset < last {
					return nil, fmt.Errorf("wave: invalid keyframe offset")
				}
				last = frame.Offset
				if err := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"root": frame.Style}}, "root"); err != nil {
					return nil, err
				}
				computed, err := styles(frame.Styles)
				if err != nil {
					return nil, err
				}
				frames = append(frames, protocol.WaveKeyframe{Offset: frame.Offset, Style: semanticstyles.MergeStyle(frame.Style), Styles: computed})
			}
			effect.Layers = append(effect.Layers, protocol.WaveLayer{Class: layer.Class, Text: layer.Text, Style: semanticstyles.MergeStyle(layer.Style), Styles: dynamic, Keyframes: frames, When: when, Duration: duration, Delay: delay, Easing: *ease, Iterations: iterations, Loop: layer.Loop})
		}
		result.ShowEffect = effect
	}
	raw, err := protocol.Marshal("WaveConfig", result)
	if err != nil {
		return nil, err
	}
	return raw, nil
}

// UnmarshalJSON restores immutable expression descriptions through the same validator.
func (c *Config) UnmarshalJSON(raw []byte) error {
	value, err := protocol.Decode[protocol.WaveConfig]("WaveConfig", raw)
	if err != nil {
		return err
	}
	next := Config{Disabled: value.Disabled, TriggerType: Trigger(value.TriggerType)}
	if value.ShowEffect != nil {
		next.ShowEffect = &Effect{Layers: []Layer{}}
		decode := func(value protocol.Expression) (expr.Expression, error) {
			raw, err := json.Marshal(value)
			if err != nil {
				return expr.Expression{}, err
			}
			return expr.Parse(raw, false)
		}
		decodeStyles := func(values map[string]protocol.Expression) (map[string]expr.Expression, error) {
			result := map[string]expr.Expression{}
			for name, value := range values {
				item, err := decode(value)
				if err != nil {
					return nil, err
				}
				result[name] = item
			}
			return result, nil
		}
		for _, layer := range value.ShowEffect.Layers {
			item := Layer{Class: layer.Class, Text: layer.Text, Style: semanticstyles.MergeStyle(layer.Style), Iterations: layer.Iterations, Loop: layer.Loop}
			item.Styles, err = decodeStyles(layer.Styles)
			if err != nil {
				return err
			}
			item.DurationExpr, err = decode(layer.Duration)
			if err != nil {
				return err
			}
			item.DelayExpr, err = decode(layer.Delay)
			if err != nil {
				return err
			}
			item.EasingExpr, err = decode(layer.Easing)
			if err != nil {
				return err
			}
			if layer.When != nil {
				item.When, err = decode(*layer.When)
				if err != nil {
					return err
				}
			}
			for _, frame := range layer.Keyframes {
				dynamic, err := decodeStyles(frame.Styles)
				if err != nil {
					return err
				}
				item.Keyframes = append(item.Keyframes, Keyframe{Offset: frame.Offset, Style: semanticstyles.MergeStyle(frame.Style), Styles: dynamic})
			}
			next.ShowEffect.Layers = append(next.ShowEffect.Layers, item)
		}
	}
	if _, err := next.MarshalJSON(); err != nil {
		return err
	}
	*c = next
	return nil
}
