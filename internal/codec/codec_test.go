package codec_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/codec"
	"testing"
	"time"
)

func TestApplicationStructCodecAndNullability(t *testing.T) {
	type Profile struct {
		Name string   `json:"name"`
		Age  *int     `json:"age,omitempty"`
		Tags []string `json:"tags"`
	}
	c, err := codec.For[Profile]()
	if err != nil {
		t.Fatal(err)
	}
	for _, data := range []string{`{"name":"A","tags":[]}`, `{"name":"A","tags":null,"age":null}`, `{"name":"A","tags":["go"],"age":0}`} {
		if err := codec.Validate(c, []byte(data)); err != nil {
			t.Fatalf("%s: %v", data, err)
		}
	}
	for _, data := range []string{`{"tags":[]}`, `{"name":"A","tags":"bad"}`, `{"name":"A","tags":[],"extra":true}`, `{"name":"A","tags":[],"age":9007199254740992}`} {
		if err := codec.Validate(c, []byte(data)); err == nil {
			t.Errorf("accepted invalid data %s", data)
		}
	}
	_, null, err := codec.Encode[[]string](nil)
	if err != nil || string(null) != "null" {
		t.Fatalf("nil slice lost: %s %v", null, err)
	}
	_, empty, err := codec.Encode([]string{})
	if err != nil || string(empty) != "[]" {
		t.Fatalf("empty slice lost: %s %v", empty, err)
	}
	_, data, err := codec.Encode(Profile{Name: "A", Tags: []string{}})
	if err != nil || !json.Valid(data) {
		t.Fatal(err)
	}
}
func TestUnsupportedCodecsDoNotMasqueradeAsObjects(t *testing.T) {
	if _, err := codec.For[time.Time](); err == nil {
		t.Fatal("date needs an explicit temporal codec")
	}
	if _, err := codec.For[chan int](); err == nil {
		t.Fatal("channel accepted")
	}
	type Recursive struct {
		Next *Recursive `json:"next"`
	}
	if _, err := codec.For[Recursive](); err == nil {
		t.Fatal("unbounded recursive codec accepted")
	}
}
