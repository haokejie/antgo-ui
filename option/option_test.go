package option_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/option"
	"testing"
)

func TestPresenceNullAndZeroRoundtrip(t *testing.T) {
	for _, v := range []option.Value[bool]{{}, option.Null[bool](), option.Some(false), option.Some(true)} {
		data, err := json.Marshal(v)
		if err != nil {
			t.Fatal(err)
		}
		var got option.Value[bool]
		if err = json.Unmarshal(data, &got); err != nil {
			t.Fatal(err)
		}
		if got.IsSet() != v.IsSet() || got.IsNull() != v.IsNull() {
			t.Fatalf("presence lost: %s", data)
		}
		a, ok := got.Get()
		b, wantOK := v.Get()
		if a != b || ok != wantOK {
			t.Fatal("value lost")
		}
	}
	data, _ := json.Marshal(option.Some([]string{}))
	if string(data) != `{"state":"value","value":[]}` {
		t.Fatalf("empty list lost: %s", data)
	}
}
func TestMalformedOptionDoesNotMutateValue(t *testing.T) {
	for _, data := range []string{`{}`, `{"state":"unknown"}`, `{"state":"value"}`, `{"state":"value","value":null}`, `{"state":"null","value":false}`, `{"state":"value","value":true,"extra":1}`} {
		v := option.Some(false)
		if err := json.Unmarshal([]byte(data), &v); err == nil {
			t.Errorf("accepted %s", data)
		}
		got, ok := v.Get()
		if !ok || got {
			t.Fatal("invalid data mutated value")
		}
	}
}

func TestSomeNilDoesNotCollapseIntoNull(t *testing.T) {
	if _, err := json.Marshal(option.Some[[]string](nil)); err == nil {
		t.Fatal("nil Some must not silently become Null")
	}
}
