package colorpicker

import (
	"bytes"
	"encoding/json"
	"testing"
)

func colorJSON(t *testing.T, c Color) []byte {
	t.Helper()
	raw, err := json.Marshal(c)
	if err != nil {
		t.Fatal(err)
	}
	return raw
}
func TestColorPresenceAndClearedAreDistinct(t *testing.T) {
	if !Undefined().IsUndefined() || !Null().IsNull() {
		t.Fatal("undefined/null presence changed")
	}
	cleared, err := Parse("")
	if err != nil {
		t.Fatal(err)
	}
	yes, err := cleared.IsCleared()
	if err != nil || !yes || cleared.IsNull() || cleared.IsUndefined() {
		t.Fatalf("cleared is a color snapshot: %v %v", yes, err)
	}
	for _, c := range []Color{Undefined(), Null(), cleared} {
		raw := colorJSON(t, c)
		var decoded Color
		if err = json.Unmarshal(raw, &decoded); err != nil {
			t.Fatal(err)
		}
		if !bytes.Equal(raw, colorJSON(t, decoded)) {
			t.Fatal("computed presence changed")
		}
	}
}
func TestColorSourceConstructorsAndGradientKeepEncodedChannels(t *testing.T) {
	a, err := FromRGB(1.125, 2.5, 3.75, 0.333333333333)
	if err != nil {
		t.Fatal(err)
	}
	b, err := FromHSB(123.456, 0.4321, 0.8765, 0.625)
	if err != nil {
		t.Fatal(err)
	}
	gradient, err := Gradient([]Stop{{Color: a, Percent: 0}, {Color: b, Percent: 33.125}, {Color: a, Percent: 100}})
	if err != nil {
		t.Fatal(err)
	}
	stops, err := gradient.Stops()
	if err != nil || len(stops) != 3 {
		t.Fatalf("gradient: %v %v", stops, err)
	}
	for i, want := range []Stop{{Color: a, Percent: 0}, {Color: b, Percent: 33.125}, {Color: a, Percent: 100}} {
		if stops[i].Percent != want.Percent || !bytes.Equal(colorJSON(t, stops[i].Color), colorJSON(t, want.Color)) {
			t.Fatalf("stop %d lost original cache/percentage", i)
		}
	}
	raw := colorJSON(t, gradient)
	var decoded Color
	if err = json.Unmarshal(raw, &decoded); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(raw, colorJSON(t, decoded)) {
		t.Fatal("gradient snapshot did not round trip")
	}
	css, err := gradient.ToCSS()
	if err != nil || css == "" {
		t.Fatalf("source description missing: %s %v", css, err)
	}
}
func TestColorRejectsNonSnapshotComputedObjects(t *testing.T) {
	for _, raw := range []string{`{"kind":"string","scalar":"red"}`, `{"kind":"object","object":{"fields":{"version":{"kind":"number","number":"1"}}}}`} {
		var c Color
		if err := json.Unmarshal([]byte(raw), &c); err == nil {
			t.Fatalf("accepted non-snapshot %s", raw)
		}
	}
}
