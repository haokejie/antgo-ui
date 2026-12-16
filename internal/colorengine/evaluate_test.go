package colorengine

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
)

func TestColorEnginePreservesFractionalHSBThroughAtomicWire(t *testing.T) {
	var wire json.RawMessage
	input := map[string]float64{"h": 123.456, "s": .333333, "b": .123456, "a": .25}
	if err := Call(t.Context(), "constructEncoded", input, &wire); err != nil {
		t.Fatal(err)
	}
	var description struct {
		HSB      struct{ H, S, B, A float64 } `json:"hsb"`
		Cleared  bool                         `json:"cleared"`
		Gradient bool                         `json:"isGradient"`
	}
	if err := Call(t.Context(), "describeEncoded", wire, &description); err != nil {
		t.Fatal(err)
	}
	// The pinned CJS constructor normalizes hue with modulo arithmetic.
	if description.HSB.H != 123.45600000000002 || description.HSB.S != input["s"] || description.HSB.B != input["b"] || description.HSB.A != input["a"] || description.Cleared || description.Gradient {
		t.Fatalf("original HSB precision changed: %+v", description)
	}
}

func TestColorEngineKeepsClearedAndGradientStateAndRejectsInvalidRequests(t *testing.T) {
	var clear json.RawMessage
	if err := Call(t.Context(), "constructEncoded", nil, &clear); err != nil {
		t.Fatal(err)
	}
	var description struct {
		Cleared bool   `json:"cleared"`
		CSS     string `json:"css"`
	}
	if err := Call(t.Context(), "describeEncoded", clear, &description); err != nil || !description.Cleared || description.CSS != "rgba(0,0,0,0)" {
		t.Fatalf("cleared color changed: %+v %v", description, err)
	}
	var gradient json.RawMessage
	if err := Call(t.Context(), "gradientEncoded", []any{map[string]any{"color": clear, "percent": 0.25}, map[string]any{"color": clear, "percent": 99.75}}, &gradient); err != nil {
		t.Fatal(err)
	}
	var stops struct {
		Gradient bool `json:"isGradient"`
		Colors   []struct {
			Color   json.RawMessage `json:"color"`
			Percent float64         `json:"percent"`
		} `json:"colors"`
	}
	if err := Call(t.Context(), "describeEncoded", gradient, &stops); err != nil || !stops.Gradient || len(stops.Colors) != 2 || stops.Colors[0].Percent != .25 || stops.Colors[1].Percent != 99.75 {
		t.Fatalf("gradient state changed: %+v %v", stops, err)
	}
	if err := Call(t.Context(), "readColor", map[string]any{"version": 1, "unexpected": true}, &description); err == nil {
		t.Fatal("invalid color snapshot accepted")
	}
	if err := Call(t.Context(), "missing", nil, &description); err == nil {
		t.Fatal("unknown engine export accepted")
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if err := Call(ctx, "constructEncoded", "red", &clear); !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled request executed: %v", err)
	}
}
