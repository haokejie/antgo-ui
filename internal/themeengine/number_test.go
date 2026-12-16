package themeengine

import (
	"math"
	"testing"
)

func TestStringNumericLiteral(t *testing.T) {
	for text, want := range map[string]float64{"": 0, " \ufeff\u2028": 0, "0x10": 16, "0b101": 5, "0o17": 15, "\ufeff42.5\u00a0": 42.5, ".5": .5, "-2e2": -200, "1e999": math.Inf(1), "+Infinity": math.Inf(1), "-Infinity": math.Inf(-1)} {
		if got := stringNumber(text); got != want {
			t.Errorf("%q = %v, want %v", text, got, want)
		}
	}
	for _, text := range []string{"0x", "-0x10", "0b2", "0x1p2", "1_000", "Inf", "NaN", "12px", "\u008542", "infinity", "1.2.3"} {
		if !math.IsNaN(stringNumber(text)) {
			t.Error(text)
		}
	}
}

func TestGradientFloatPrefix(t *testing.T) {
	for text, want := range map[string]float64{"\ufeff25%": 25, "\u00a0-2.5em": -2.5, "1e": 1, ".3x": .3, "0x10": 0, "+Infinity!": math.Inf(1)} {
		if got := ParseFloatPrefix(text); got != want {
			t.Errorf("%q = %v, want %v", text, got, want)
		}
	}
	for _, text := range []string{"\u008525%", "none", "."} {
		if !math.IsNaN(ParseFloatPrefix(text)) {
			t.Fatal(text)
		}
	}
}
