package event_test

import (
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/event"
	"reflect"
	"testing"
)

func TestParseBindingRestoresCommandsWithoutReexecutingGoActions(t *testing.T) {
	original := event.Do[struct{}](selectbox.NewRef("parsed-binding").Blur())
	raw, err := original.JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	restored, err := event.ParseBinding[struct{}](raw)
	if err != nil {
		t.Fatal(err)
	}
	if !restored.IsSet() {
		t.Fatal("binding presence was lost")
	}
	next, err := restored.JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	var before, after any
	if err = json.Unmarshal(raw, &before); err != nil {
		t.Fatal(err)
	}
	if err = json.Unmarshal(next, &after); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(before, after) {
		t.Fatalf("changed restored commands: %s / %s", raw, next)
	}
	for _, bad := range []string{`{"kind":"local"}`, `{"kind":"script"}`, `{"kind":"local","commands":[{"type":5}]}`} {
		if _, err := event.ParseBinding[struct{}](json.RawMessage(bad)); err == nil {
			t.Fatalf("accepted %s", bad)
		}
	}
}

func TestParseBindingPreservesEndpointAndRejectsInvalidUnion(t *testing.T) {
	endpoint, err := event.NewEndpoint[struct{}]("/actions/parsed-query", func(context.Context, struct{}) (event.Result, error) { return event.Result{}, nil }, event.WithKind(event.Query), event.WithRegions("results"))
	if err != nil {
		t.Fatal(err)
	}
	raw, err := endpoint.Binding().JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	restored, err := event.ParseBinding[struct{}](raw)
	if err != nil {
		t.Fatal(err)
	}
	next, err := restored.JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	if string(next) != string(raw) {
		t.Fatalf("endpoint changed: %s / %s", raw, next)
	}
	for _, bad := range []string{
		`{"kind":"query","commands":[]}`,
		`{"kind":"query","path":"//remote/endpoint","schema":"id","commands":[]}`,
		`{"kind":"query","path":"/local","schema":"","commands":[]}`,
		`{"kind":"query","path":"/local","schema":"id","commands":[{"type":"select.control"}]}`,
		`{"kind":"query","path":"/local","schema":"id","commands":[],"targets":["x","x"]}`,
		`{"kind":"local","commands":[{"type":"select.control"}],"path":"/local"}`,
		`{"kind":"local","commands":[{"type":"select.control"}],"schema":"id"}`,
		`{"kind":"local","commands":[{"type":"select.control"}],"targets":[]}`,
	} {
		if _, err := event.ParseBinding[struct{}](json.RawMessage(bad)); err == nil {
			t.Fatalf("accepted invalid union: %s", bad)
		}
	}
}
