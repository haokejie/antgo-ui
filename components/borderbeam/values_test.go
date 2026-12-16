package borderbeam

import (
	"encoding/json"
	"math"
	"os"
	"testing"
)

func TestPinnedNativeGradients(t *testing.T) {
	raw, err := os.ReadFile("testdata/gradients.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures []struct {
		Color    json.RawMessage
		Expected *string
	}
	if err = json.Unmarshal(raw, &fixtures); err != nil {
		t.Fatal(err)
	}
	for _, fixture := range fixtures {
		var input any
		if string(fixture.Color) != "null" {
			if fixture.Color[0] == '"' {
				var text string
				err = json.Unmarshal(fixture.Color, &text)
				input = text
			} else {
				var gradient Gradient
				err = json.Unmarshal(fixture.Color, &gradient)
				input = gradient
			}
		}
		if err != nil {
			t.Fatal(err)
		}
		got, present, err := beamGradient(input)
		if err != nil || present != (fixture.Expected != nil) || fixture.Expected != nil && got != *fixture.Expected {
			t.Fatalf("%s: got %q/%t, want %v: %v", fixture.Color, got, present, fixture.Expected, err)
		}
	}
}

func TestCountAndInsetNativeBranches(t *testing.T) {
	type cssLength string
	for _, item := range []struct {
		raw  float64
		want int
	}{{-1, 1}, {0, 1}, {0.5, 1}, {1.9, 1}, {3.8, 3}, {math.NaN(), 1}, {math.Inf(1), 1}} {
		got, err := beamCount(item.raw)
		if err != nil || got != item.want {
			t.Fatal(item, got, err)
		}
	}
	for _, item := range []struct {
		raw  any
		want string
	}{{0, "-0px"}, {2.5, "-2.5px"}, {-2, "--2px"}, {"2em", "calc(-1 * 2em)"}, {cssLength("2em"), "calc(-1 * 2em)"}, {"", "calc(-1 * )"}} {
		got, err := insetValue(item.raw)
		if err != nil || got == nil || *got != item.want {
			t.Fatal(item, got, err)
		}
	}
}
