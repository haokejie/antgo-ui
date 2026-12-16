package theme_test

import (
	"math"
	"reflect"
	"sync"
	"testing"

	"github.com/haokejie/antgo-ui/theme"
)

func TestComputeOwnershipAndOrder(t *testing.T) {
	seed := theme.Seed()
	seed["colorPrimary"] = "#bad"
	if theme.Seed()["colorPrimary"] != "#1677ff" {
		t.Fatal("mutable seed leaked")
	}
	input := theme.Token{"colorPrimary": "#7b2cbf", "borderRadius": 0, "motion": false, "padding": 0}
	actual, err := theme.Compute(theme.Config{Token: input, Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}})
	if err != nil {
		t.Fatal(err)
	}
	if actual["fontSize"] != float64(12) || actual["controlHeight"] != float64(28) || actual["borderRadius"] != float64(0) || actual["padding"] != float64(0) || actual["motionDurationFast"] != "0s" {
		t.Fatalf("zero/algorithm semantics: %#v", actual)
	}
	if input["borderRadius"] != 0 {
		t.Fatal("input mutated")
	}
	defaults, err := theme.Compute(theme.Config{})
	if err != nil {
		t.Fatal(err)
	}
	defaults["colorPrimary"] = "#bad"
	next, err := theme.Compute(theme.Config{})
	if err != nil {
		t.Fatal(err)
	}
	if next["colorPrimary"] != "#1677ff" {
		t.Fatal("result shared between calls")
	}
}

func TestComputeRejectsContractErrors(t *testing.T) {
	cases := []theme.Config{
		{Algorithm: []theme.Algorithm{}}, {Algorithm: []theme.Algorithm{"mystery"}},
		{Token: theme.Token{"unknown": 1}}, {Token: theme.Token{"fontSize": nil}},
		{Token: theme.Token{"fontSize": "14"}}, {Token: theme.Token{"motion": 0}},
		{Token: theme.Token{"colorPrimary": true}}, {Token: theme.Token{"fontSize": math.NaN()}},
		{Token: theme.Token{"fontSize": math.Inf(1)}}, {Token: theme.Token{"fontSize": uint64(1 << 63)}},
		{Token: theme.Token{"fontSize": 0}}, {Token: theme.Token{"colorPrimary": "not-a-color"}},
		{Token: theme.Token{"colorPrimary": "#12345"}}, {Token: theme.Token{"colorPrimary": "rgb(1,2,3)extra"}},
		{Token: theme.Token{"colorPrimary": "rgb()"}}, {Token: theme.Token{"colorPrimary": "rgb(1,2)"}},
	}
	for i, config := range cases {
		if result, err := theme.Compute(config); err == nil || result != nil {
			t.Errorf("case %d accepted: result=%v err=%v", i, result, err)
		}
	}
}

func TestComputeRequestIsolation(t *testing.T) {
	var wg sync.WaitGroup
	for _, primary := range []string{"#ff0000", "#00ff00", "#0000ff", "#7b2cbf"} {
		wg.Go(func() {
			config := theme.Config{Token: theme.Token{"colorPrimary": primary}}
			want, err := theme.Compute(config)
			if err != nil {
				t.Error(err)
				return
			}
			for range 3 {
				got, err := theme.Compute(config)
				if err != nil || !reflect.DeepEqual(got, want) {
					t.Errorf("cross-request theme data: %v", err)
				}
			}
		})
	}
	wg.Wait()
}

func BenchmarkCompute(b *testing.B) {
	for b.Loop() {
		_, err := theme.Compute(theme.Config{Token: theme.Token{"colorPrimary": "#7b2cbf"}, Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}})
		if err != nil {
			b.Fatal(err)
		}
	}
}
