package themeengine

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"
)

func TestUpstreamFixtures(t *testing.T) {
	data, err := os.ReadFile("testdata/upstream.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures struct {
		Cases []struct {
			Name       string
			Token      map[string]any
			Algorithms []string
			Expected   map[string]any
		}
	}
	if err = json.Unmarshal(data, &fixtures); err != nil {
		t.Fatal(err)
	}
	for _, test := range fixtures.Cases {
		t.Run(test.Name, func(t *testing.T) {
			actual, err := Compute(test.Token, test.Algorithms)
			if err != nil {
				t.Fatal(err)
			}
			for name, expected := range test.Expected {
				if !reflect.DeepEqual(actual[name], expected) {
					t.Errorf("%s = %#v, want %#v", name, actual[name], expected)
				}
			}
			for name := range actual {
				if _, ok := test.Expected[name]; !ok {
					t.Errorf("unexpected token %s", name)
				}
			}
		})
	}
}

func TestJSFixedRounding(t *testing.T) {
	for _, test := range []struct {
		Value float64
		Want  string
	}{{0.25, "0.3"}, {0.15, "0.1"}, {0.35, "0.3"}, {-0.25, "-0.3"}, {0.05, "0.1"}} {
		if got := jsFixed(test.Value, 1); got != test.Want {
			t.Errorf("(%v).toFixed(1)=%s want %s", test.Value, got, test.Want)
		}
	}
}

func TestJSRoundNearHalf(t *testing.T) {
	for _, test := range []struct{ Value, Want float64 }{{0.49999999999999994, 0}, {-0.5000000000000001, -1}, {144.49999999999997, 144}, {144.5, 145}, {-0.5, 0}} {
		if got := jsRound(test.Value); got != test.Want {
			t.Errorf("Math.round(%v)=%v want %v", test.Value, got, test.Want)
		}
	}
}
