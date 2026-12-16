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
