package statistic

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/option"
	"os"
	"testing"
)

func TestNumberFormattingMatchesPinnedFixtures(t *testing.T) {
	raw, err := os.ReadFile("testdata/numbers.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures []struct {
		Raw, DecimalSeparator, GroupSeparator string
		Precision                             *float64
		Expected                              map[string]string
	}
	if err = json.Unmarshal(raw, &fixtures); err != nil {
		t.Fatal(err)
	}
	for _, fixture := range fixtures {
		precision := option.Value[float64]{}
		if fixture.Precision != nil {
			precision = option.Some(*fixture.Precision)
		}
		actual, err := formatNumber(fixture.Raw, fixture.DecimalSeparator, fixture.GroupSeparator, precision)
		if err != nil {
			t.Fatal(err)
		}
		if expected, numeric := fixture.Expected["integer"]; numeric {
			if !actual.Numeric || actual.Integer != expected || actual.Decimal != fixture.Expected["decimal"] {
				t.Fatalf("%q: got %#v, want %#v", fixture.Raw, actual, fixture.Expected)
			}
		} else if actual.Numeric || actual.Raw != fixture.Expected["raw"] {
			t.Fatalf("%q: got %#v, want %#v", fixture.Raw, actual, fixture.Expected)
		}
	}
}

func TestPlainNumbersPreserveStringInput(t *testing.T) {
	for _, tc := range []struct {
		value            any
		precision        float64
		integer, decimal string
	}{
		{1.23e-7, 9, "0", ".000000123"},
		{-1e21, 2, "-1,000,000,000,000,000,000,000", ".00"},
		{1e-8, 5, "0", ".00000"},
	} {
		got, err := formatNumber(valueText(tc.value), ".", ",", option.Some(tc.precision))
		if err != nil || !got.Numeric || got.Integer != tc.integer || got.Decimal != tc.decimal {
			t.Fatalf("value %v: %+v (%v)", tc.value, got, err)
		}
	}
	raw, err := formatNumber(valueText("1e21"), ".", ",", option.Some(2.0))
	if err != nil || raw.Numeric || raw.Raw != "1e21" {
		t.Fatalf("exponential string was reformatted: %+v (%v)", raw, err)
	}
}
