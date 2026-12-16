package value_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/value"
	"math"
	"strings"
	"testing"
)

func TestLosslessValuesAndPresence(t *testing.T) {
	var item value.Value
	raw := `{"kind":"object","object":{"fields":{"__proto__":{"kind":"string","scalar":"own"},"slots":{"kind":"array","array":{"length":4,"items":{"1":{"kind":"undefined"},"2":{"kind":"null"},"3":{"kind":"number","number":"NaN"}}}}}}}`
	if err := json.Unmarshal([]byte(raw), &item); err != nil {
		t.Fatal(err)
	}
	own, present, err := item.Lookup("__proto__")
	if err != nil || !present {
		t.Fatal(err)
	}
	var text string
	if err = own.Decode(&text); err != nil || text != "own" {
		t.Fatal(text, err)
	}
	slots, _, _ := item.Lookup("slots")
	if size, err := slots.Len(); err != nil || size != 4 {
		t.Fatal(size, err)
	}
	for index := 0; index < 4; index++ {
		entry, present, err := slots.Lookup(index)
		if err != nil || present != (index != 0) {
			t.Fatal(index, present, err)
		}
		if index < 2 && !entry.IsUndefined() {
			t.Fatal(index, entry.Kind())
		}
		if index == 2 && !entry.IsNull() {
			t.Fatal(entry.Kind())
		}
		if index == 3 {
			n, err := entry.Float64()
			if err != nil || !math.IsNaN(n) {
				t.Fatal(n, err)
			}
		}
	}
	if _, err = item.JSON(); err == nil {
		t.Fatal("lost holes or nonfinite value")
	}
	encoded, err := json.Marshal(item)
	if err != nil || !strings.Contains(string(encoded), `"__proto__"`) {
		t.Fatal(string(encoded), err)
	}
	for _, text := range []string{"-0", "Infinity", "-Infinity", "1.5e2"} {
		if err = json.Unmarshal([]byte(`{"kind":"number","number":"`+text+`"}`), &item); err != nil {
			t.Fatal(err)
		}
		n, err := item.Float64()
		if err != nil {
			t.Fatal(err)
		}
		if text == "-0" && !math.Signbit(n) {
			t.Fatal("lost negative zero")
		}
	}
	var zero value.Value
	if !zero.IsUndefined() {
		t.Fatal(zero)
	}
	if _, _, err = slots.Lookup(-1); err == nil {
		t.Fatal("negative index accepted")
	}
	if _, _, err = slots.Lookup(0.5); err == nil {
		t.Fatal("fractional index accepted")
	}
	if _, _, err = slots.Lookup("0"); err == nil {
		t.Fatal("string array index accepted")
	}
}

func TestValueCodecRejectsMalformedShapes(t *testing.T) {
	shape, err := codec.For[value.Value]()
	if err != nil {
		t.Fatal(err)
	}
	for _, raw := range []string{
		`{"kind":"undefined","scalar":null}`, `{"kind":"string","scalar":null}`, `{"kind":"boolean","scalar": null }`,
		`{"kind":"number","number":"01"}`, `{"kind":"number","number":"1e999"}`, `{"kind":"number","number":"undefined"}`,
		`{"kind":"array","array":{"length":1,"items":{"1":{"kind":"null"}}}}`,
		`{"kind":"array","array":{"length":1,"items":{"00":{"kind":"null"}}}}`,
		`{"kind":"array","array":{"length":-1,"items":{}}}`, `{"kind":"object","object":{"fields":null}}`,
		`{"kind":"object","object":{"fields":{}},"array":{"length":0,"items":{}}}`, `{"kind":"wat"}`, `null`,
	} {
		var value value.Value
		if err = json.Unmarshal([]byte(raw), &value); err == nil {
			t.Errorf("Unmarshal accepted %s", raw)
		}
		if err = codec.Validate(shape, []byte(raw)); err == nil {
			t.Errorf("codec accepted %s", raw)
		}
	}
	var dense value.Value
	if err = json.Unmarshal([]byte(`{"kind":"array","array":{"length":2,"items":{"0":{"kind":"string","scalar":"a"},"1":{"kind":"null"}}}}`), &dense); err != nil {
		t.Fatal(err)
	}
	data, err := dense.JSON()
	if err != nil || string(data) != `["a",null]` {
		t.Fatal(string(data), err)
	}
}
