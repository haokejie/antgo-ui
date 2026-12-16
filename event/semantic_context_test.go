package event_test

import (
	"bytes"
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestResolverContextIsValidatedBeforeBusinessHandler(t *testing.T) {
	registry, err := semantic.NewRegistry(semantic.Definition{Name: "go:restored@1", Component: "Switch", Resolve: func(semantic.Info) semantic.Slots {
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "restored-resolver"}}
	}})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := registry.Ref("go:restored@1")
	if err != nil {
		t.Fatal(err)
	}
	app, err := antgo.New(antgo.Options{Semantics: registry})
	if err != nil {
		t.Fatal(err)
	}
	bundle, err := assets.Load()
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	endpoint, err := event.NewEndpoint[input.Change]("/semantic-context", func(context.Context, input.Change) (event.Result, error) {
		calls++
		return event.Result{Fragments: []event.Fragment{event.Replace("target", switcher.New(switcher.Props{ID: "restored"}))}}, nil
	}, event.WithRegions("target"))
	if err != nil {
		t.Fatal(err)
	}
	raw, err := endpoint.Binding().JSON(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	binding, err := protocol.Decode[protocol.Binding]("Binding", raw)
	if err != nil {
		t.Fatal(err)
	}
	for name, mutate := range map[string]func(*protocol.SemanticResolverRef){"valid": func(*protocol.SemanticResolverRef) {}, "unknown": func(r *protocol.SemanticResolverRef) { r.Name = "go:missing@1" }, "wrong component": func(r *protocol.SemanticResolverRef) { r.Component = "Button" }, "wrong registry": func(r *protocol.SemanticResolverRef) { r.Registry = strings.Repeat("0", 64) }} {
		t.Run(name, func(t *testing.T) {
			display := rootThemeContext(map[string]int{"target": 1})
			display.Scopes[0].Config.Switch = &protocol.SemanticDefaults{ClassNames: map[string]string{}, Style: map[string]string{}, Styles: []protocol.SemanticStyle{}, Resolve: &protocol.SemanticResolverRef{Name: ref.Name, Component: ref.Component, Registry: ref.Registry}}
			mutate(display.Scopes[0].Config.Switch.Resolve)
			body, err := json.Marshal(protocol.Envelope{Protocol: protocol.Version, Build: bundle.Build(), Scope: "page", Request: "request", Instance: "controller", Event: "change", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{"target": 1}, Data: json.RawMessage(`{"value":"test"}`), Context: display})
			if err != nil {
				t.Fatal(err)
			}
			request := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(body))
			request.Header.Set("Content-Type", "application/json")
			response := httptest.NewRecorder()
			before := calls
			app.EventHandler(endpoint).ServeHTTP(response, request)
			if name == "valid" {
				if response.Code != 200 || calls != before+1 || !strings.Contains(response.Body.String(), "restored-resolver") {
					t.Fatal(response.Code, response.Body.String())
				}
			} else if response.Code != 400 || calls != before {
				t.Fatal("unvalidated resolver reached callback", response.Code, response.Body.String())
			}
		})
	}
}
