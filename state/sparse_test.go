package state_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"math"
	"strings"
	"testing"
)

func TestSparsePresenceRoundTripAndCopy(t *testing.T) {
	text := "tail"
	original := state.NewSparse(option.Value[*string]{}, option.Null[*string](), option.Some(&text), option.Value[*string]{})
	raw, err := json.Marshal(original)
	if err != nil {
		t.Fatal(err)
	}
	const expected = `{"length":4,"entries":{"1":null,"2":"tail"}}`
	if string(raw) != expected {
		t.Fatalf("got %s", raw)
	}
	var round state.Sparse[*string]
	if err = json.Unmarshal(raw, &round); err != nil {
		t.Fatal(err)
	}
	if round.Len() != 4 || round.At(0).IsSet() || !round.At(1).IsNull() || round.At(3).IsSet() || round.At(4).IsSet() {
		t.Fatal("presence lost")
	}
	item, present := round.At(2).Get()
	if !present || item == nil || *item != "tail" {
		t.Fatal("value lost")
	}
	next, err := round.With(7, option.Value[*string]{})
	if err != nil {
		t.Fatal(err)
	}
	if next.Len() != 8 || round.Len() != 4 || next.At(7).IsSet() {
		t.Fatal("With must preserve holes without mutating original")
	}
	next, err = next.With(2, option.Value[*string]{})
	if err != nil {
		t.Fatal(err)
	}
	if next.At(2).IsSet() || !round.At(2).IsSet() {
		t.Fatal("With removal changed original")
	}
	if _, err = next.With(math.MaxUint32, option.Some(&text)); err == nil {
		t.Fatal("invalid JavaScript array index accepted")
	}
	var empty state.Sparse[bool]
	raw, err = json.Marshal(empty)
	if err != nil || string(raw) != `{"length":0,"entries":{}}` {
		t.Fatalf("zero value: %s %v", raw, err)
	}
}
func TestSparseRejectsInvalidWireAndKeepsReceiver(t *testing.T) {
	original := state.NewSparse(option.Some(false))
	invalid := []string{
		`null`, `[]`, `{}`, `{"length":0}`, `{"length":0,"entries":null}`, `{"length":1,"entries":[]}`,
		`{"length":-1,"entries":{}}`, `{"length":1.5,"entries":{}}`, `{"length":4294967296,"entries":{}}`,
		`{"length":1,"entries":{"1":false}}`, `{"length":1,"entries":{"00":false}}`, `{"length":1,"entries":{"-0":false}}`,
		`{"length":1,"entries":{"__proto__":false}}`, `{"length":1,"entries":{"0":null}}`, `{"length":1,"entries":{"0":"false"}}`,
		`{"length":0,"entries":{},"extra":true}`, `{"length":1,"entries":{"0":false}} {}`,
	}
	for _, input := range invalid {
		t.Run(input, func(t *testing.T) {
			value := original
			if err := json.Unmarshal([]byte(input), &value); err == nil {
				t.Fatal("invalid sparse data accepted")
			}
			if value.Len() != 1 {
				t.Fatal("failed decode mutated length")
			}
			if flag, set := value.At(0).Get(); !set || flag {
				t.Fatal("failed decode mutated entries")
			}
		})
	}
	var exponent state.Sparse[bool]
	if err := json.Unmarshal([]byte(`{"length":1e0,"entries":{"0":false}}`), &exponent); err != nil || exponent.Len() != 1 {
		t.Fatalf("numeric length: %v", err)
	}
}
func TestSparseCodecsRejectAmbiguousOrRecursiveTypes(t *testing.T) {
	type recursive struct {
		Children state.Sparse[*recursive] `json:"children"`
	}
	if _, err := codec.For[recursive](); err == nil {
		t.Fatal("recursive sparse codec accepted")
	}
	if _, err := json.Marshal(state.NewSparse[recursive]()); err == nil {
		t.Fatal("recursive Marshaler must fail before encoding values")
	}
	for name, value := range map[string]any{
		"null bool":           state.NewSparse(option.Null[bool]()),
		"some nil":            state.NewSparse(option.Some((*string)(nil))),
		"unsafe integer":      state.NewSparse(option.Some(int64(9_007_199_254_740_992))),
		"unsupported element": state.NewSparse[chan int](),
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := json.Marshal(value); err == nil {
				t.Fatal("invalid sparse value accepted")
			}
		})
	}
	shape, err := codec.For[state.Sparse[bool]]()
	if err != nil {
		t.Fatal(err)
	}
	if shape.Kind != "array" || !codec.IsSparse(shape) || shape.Items.Kind != "boolean" {
		t.Fatal("wrong logical codec")
	}
	if err = codec.Validate(shape, []byte(`{"length":4294967295,"entries":{"4294967294":false}}`)); err != nil {
		t.Fatal(err)
	}
	var value state.Sparse[bool]
	if err = json.Unmarshal([]byte(`{"length":4294967295,"entries":{"4294967294":false}}`), &value); err != nil || value.Len() != math.MaxUint32 {
		t.Fatalf("max length: %v", err)
	}
	bad := shape
	bad.Kind = "object"
	if err = codec.Validate(bad, []byte(`{}`)); err == nil {
		t.Fatal("sparse format on object accepted")
	}
	dense, _ := codec.For[[]bool]()
	if codec.BindingCompatible(shape, dense) {
		t.Fatal("sparse and dense arrays cannot share transport codec")
	}
	raw, _ := json.Marshal(state.NewSparse(option.Some(false)))
	data, err := codec.Data(shape, raw)
	if err != nil {
		t.Fatal(err)
	}
	_, item, present, err := codec.At(shape, data, []any{float64(0)})
	if err != nil || !present || item != false {
		t.Fatal("present false lost")
	}
	if _, _, _, err = codec.At(shape, nil, []any{float64(math.MaxUint32)}); err == nil || !strings.Contains(err.Error(), "index") {
		t.Fatal("invalid numeric sparse path accepted")
	}
}
