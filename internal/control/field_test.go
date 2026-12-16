package control

import (
	"context"
	"encoding/json"
	"errors"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"reflect"
	"testing"
)

type fieldLabelled struct {
	Value value.Value `json:"value"`
	Label value.Value `json:"label"`
}

func typedFieldResult[T any](t *testing.T, raw json.RawMessage, want T) {
	t.Helper()
	expected, err := codec.For[T]()
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	field := &Field{Source: func(_ context.Context, got protocol.Codec) (json.RawMessage, json.RawMessage, error) {
		calls++
		if !reflect.DeepEqual(got, expected) {
			t.Fatalf("lost the control's actual codec: %#v / %#v", got, expected)
		}
		return json.RawMessage(`{"model":"form","path":["city"]}`), raw, nil
	}}
	ctx := WithField(t.Context(), field)
	got, controlled, binding, err := Resolve(ctx, option.Value[T]{}, option.Value[T]{}, state.Binding[T]{}, *new(T))
	if err != nil || !controlled || binding == nil || binding.Model != "form" || calls != 1 || !reflect.DeepEqual(got, want) || !field.Claimed {
		t.Fatal(got, want, controlled, binding, calls, err)
	}
	if _, _, _, err = Resolve(ctx, option.Value[T]{}, option.Value[T]{}, state.Binding[T]{}, *new(T)); err == nil || calls != 1 {
		t.Fatal("second control consumed a named field", calls, err)
	}
}

func TestFieldSourceCarriesTheActualCodecAndComputedEnvelopes(t *testing.T) {
	var label fieldLabelled
	raw := json.RawMessage(`{"value":{"kind":"string","scalar":"a"},"label":{"kind":"undefined"}}`)
	if err := json.Unmarshal(raw, &label); err != nil {
		t.Fatal(err)
	}
	typedFieldResult(t, raw, label)
	typedFieldResult(t, raw, &label)
	typedFieldResult[*fieldLabelled](t, nil, nil)
	typedFieldResult(t, nil, fieldLabelled{})
	var computed value.Value
	computedRaw := json.RawMessage(`{"kind":"object","object":{"fields":{"value":{"kind":"string","scalar":"a"},"label":{"kind":"null"}}}}`)
	if err := json.Unmarshal(computedRaw, &computed); err != nil {
		t.Fatal(err)
	}
	typedFieldResult(t, computedRaw, computed)
	typedFieldResult(t, nil, value.Value{})
	var array []value.Value
	arrayRaw := json.RawMessage(`[{"kind":"undefined"},{"kind":"string","scalar":"a"}]`)
	if err := json.Unmarshal(arrayRaw, &array); err != nil {
		t.Fatal(err)
	}
	typedFieldResult(t, arrayRaw, array)
	typedFieldResult[[]value.Value](t, nil, nil)
	typedFieldResult[[]string](t, json.RawMessage(`[]`), []string{})
	typedFieldResult(t, nil, "")
	typedFieldResult(t, nil, false)
}

func TestFieldSourceFailureDoesNotClaimTheControl(t *testing.T) {
	for _, source := range []func(context.Context, protocol.Codec) (json.RawMessage, json.RawMessage, error){
		nil,
		func(context.Context, protocol.Codec) (json.RawMessage, json.RawMessage, error) {
			return nil, nil, errors.New("source failed")
		},
		func(context.Context, protocol.Codec) (json.RawMessage, json.RawMessage, error) {
			return json.RawMessage(`{}`), nil, nil
		},
		func(context.Context, protocol.Codec) (json.RawMessage, json.RawMessage, error) {
			return json.RawMessage(`{"model":"form","path":[]}`), json.RawMessage(`false`), nil
		},
	} {
		field := &Field{Source: source}
		if _, _, err := fieldSource[string](WithField(t.Context(), field)); err == nil || field.Claimed {
			t.Fatal("invalid source was accepted or claimed ownership", field.Claimed, err)
		}
	}
}
