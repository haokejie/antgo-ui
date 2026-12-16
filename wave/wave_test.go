package wave_test

import (
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/wave"
	"math"
	"testing"
	"time"
)

func TestConfigRoundTripAndCommandSnapshot(t *testing.T) {
	style := semantic.Style{"border": "2px solid"}
	config := wave.Config{TriggerType: wave.PointerDown, ShowEffect: &wave.Effect{Layers: []wave.Layer{{Style: style, Styles: map[string]expr.Expression{"border-color": wave.Token("colorPrimary"), "width": wave.Pixels(wave.Node("width"))}, When: expr.Boolean(wave.Event("isTrusted")), Duration: 1200 * time.Millisecond, Easing: "ease-out", Keyframes: []wave.Keyframe{{Offset: 0, Style: semantic.Style{"opacity": "1"}}, {Offset: 1, Style: semantic.Style{"opacity": "0"}}}}}}}
	raw, err := json.Marshal(config)
	if err != nil {
		t.Fatal(err)
	}
	var restored wave.Config
	if err = json.Unmarshal(raw, &restored); err != nil {
		t.Fatal(err)
	}
	again, err := json.Marshal(restored)
	if err != nil || string(raw) != string(again) {
		t.Fatalf("round trip %s %v", again, err)
	}
	action := wave.Set("scope", config)
	style["border"] = "99px solid"
	command, err := action.JSON(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	var result struct {
		Type, Target string
		Data         json.RawMessage
	}
	if err = json.Unmarshal(command, &result); err != nil {
		t.Fatal(err)
	}
	if result.Type != "wave.set" || result.Target != "scope" || string(result.Data) != string(raw) {
		t.Fatalf("mutable command %s", command)
	}
}
func TestDefaultsAndEmptyEffectAreDistinct(t *testing.T) {
	for _, trigger := range []wave.Trigger{"", wave.Click, wave.MouseDown, wave.MouseUp, wave.PointerDown, wave.PointerUp} {
		raw, err := json.Marshal(wave.Config{TriggerType: trigger})
		if err != nil {
			t.Fatal(err)
		}
		var result map[string]any
		_ = json.Unmarshal(raw, &result)
		expected := string(trigger)
		if expected == "" {
			expected = "click"
		}
		if result["triggerType"] != expected || result["disabled"] != false || result["showEffect"] != nil {
			t.Fatalf("bad defaults %s", raw)
		}
	}
	raw, err := json.Marshal(wave.Config{ShowEffect: &wave.Effect{}})
	if err != nil {
		t.Fatal(err)
	}
	var result struct{ ShowEffect struct{ Layers []any } }
	if err = json.Unmarshal(raw, &result); err != nil || result.ShowEffect.Layers == nil || len(result.ShowEffect.Layers) != 0 {
		t.Fatalf("empty effect lost %s %v", raw, err)
	}
}
func TestInvalidDescriptionsFail(t *testing.T) {
	tests := map[string]wave.Config{"trigger": {TriggerType: "keydown"}}
	layers := map[string]wave.Layer{
		"negative": {Duration: -time.Second}, "conflict": {Duration: time.Second, DurationExpr: expr.Literal(2)}, "delay": {Delay: -time.Second}, "easing": {Easing: "linear", EasingExpr: expr.Literal("ease")}, "iterations": {Iterations: -1},
		"offset": {Keyframes: []wave.Keyframe{{Offset: 1.1}}}, "order": {Keyframes: []wave.Keyframe{{Offset: .8}, {Offset: .2}}}, "nan": {Keyframes: []wave.Keyframe{{Offset: math.NaN()}}},
		"property": {Style: semantic.Style{"color;display": "red"}}, "css": {Style: semantic.Style{"color": "red;}body{display:none"}}, "dynamic-property": {Styles: map[string]expr.Expression{"fontSize": expr.Literal("2px")}}, "unset": {Styles: map[string]expr.Expression{"color": {}}}, "scope": {When: expr.Previous()}, "operator": {DurationExpr: expr.Call("js-eval")},
	}
	for name, layer := range layers {
		tests[name] = wave.Config{ShowEffect: &wave.Effect{Layers: []wave.Layer{layer}}}
	}
	for name, value := range tests {
		t.Run(name, func(t *testing.T) {
			if _, err := json.Marshal(value); err == nil {
				t.Fatal("accepted invalid effect")
			}
		})
	}
	var result wave.Config
	if err := json.Unmarshal([]byte(`{"disabled":false,"triggerType":"click","showEffect":{"layers":[{}]}}`), &result); err == nil {
		t.Fatal("accepted malformed wire effect")
	}
}
