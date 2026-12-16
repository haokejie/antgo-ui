package event_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/state"
)

type change struct {
	Value string `json:"value"`
}

func TestTypedEndpointContract(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	endpoint, err := event.NewEndpoint[change]("/actions/test", func(_ context.Context, e change) (event.Result, error) {
		calls++
		if e.Value != "ok" {
			return event.Result{}, fmt.Errorf("unexpected value")
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("reply", ""), "received"))}}, nil
	})
	if err != nil {
		t.Fatal(err)
	}
	bindingData, err := endpoint.Binding().JSON(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	binding, err := protocol.Decode[protocol.Binding]("Binding", bindingData)
	if err != nil {
		t.Fatal(err)
	}
	var page bytes.Buffer
	if err = app.Document(antgo.PageProps{}).Render(context.Background(), &page); err != nil {
		t.Fatal(err)
	}
	script := strings.Split(strings.Split(page.String(), `id="antgo-config">`)[1], `</script>`)[0]
	configuration, err := protocol.Decode[protocol.PageConfig]("PageConfig", []byte(script))
	if err != nil {
		t.Fatal(err)
	}
	base := protocol.Envelope{Protocol: protocol.Version, Build: configuration.Build, Scope: configuration.Scope, Request: "request-1", Instance: "input-1", Event: "input.change", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{}, Data: json.RawMessage(`{"value":"ok"}`)}
	for name, mutate := range map[string]func(*protocol.Envelope){"valid": func(_ *protocol.Envelope) {}, "version": func(e *protocol.Envelope) { e.Protocol++ }, "build": func(e *protocol.Envelope) { e.Build = "old" }, "schema": func(e *protocol.Envelope) { e.Schema = "wrong" }, "dataType": func(e *protocol.Envelope) { e.Data = json.RawMessage(`{"value":123}`) }, "extraField": func(e *protocol.Envelope) { e.Data = json.RawMessage(`{"value":"ok","unexpected":true}`) }} {
		t.Run(name, func(t *testing.T) {
			e := base
			mutate(&e)
			data, _ := json.Marshal(e)
			rr := httptest.NewRecorder()
			req := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(data))
			req.Header.Set("Content-Type", "application/json")
			app.EventHandler(endpoint).ServeHTTP(rr, req)
			if name == "valid" {
				if rr.Code != 200 {
					t.Fatal(rr.Code, rr.Body.String())
				}
				response, err := protocol.Decode[protocol.Response]("Response", rr.Body.Bytes())
				if err != nil || response.Request != base.Request || len(response.Operations) != 1 {
					t.Fatalf("invalid response %s %v", rr.Body.String(), err)
				}
			} else if rr.Code < 400 {
				t.Fatal("invalid request executed")
			}
		})
	}
	if calls != 1 {
		t.Fatalf("business handler invoked %d times", calls)
	}
	for _, test := range []struct {
		method, media, body string
		status              int
	}{{"GET", "application/json", "", 405}, {"POST", "text/plain", "{}", 415}, {"POST", "application/json", strings.Repeat("x", (64<<10)+1), 413}, {"POST", "application/json", "{}", 400}} {
		rr := httptest.NewRecorder()
		req := httptest.NewRequest(test.method, endpoint.Path(), strings.NewReader(test.body))
		req.Header.Set("Content-Type", test.media)
		app.EventHandler(endpoint).ServeHTTP(rr, req)
		if rr.Code != test.status {
			t.Fatalf("%+v got %d", test, rr.Code)
		}
	}
	rr := httptest.NewRecorder()
	endpoint.ServeHTTP(rr, httptest.NewRequest(http.MethodPost, endpoint.Path(), nil))
	if rr.Code != 500 {
		t.Fatal("endpoint silently ran without application context")
	}
}
func TestEndpointRegistrationRejectsInvalidDefinitions(t *testing.T) {
	handler := func(context.Context, change) (event.Result, error) { return event.Result{}, nil }
	for _, path := range []string{"https://example.org/action", "//host/action", "/a/../b", "/action?q=1"} {
		if _, err := event.NewEndpoint(path, handler); err == nil {
			t.Errorf("accepted %s", path)
		}
	}
	if _, err := event.NewEndpoint[change]("/action", nil); err == nil {
		t.Fatal("nil handler accepted")
	}
	if _, err := event.NewEndpoint[func()]("/action", func(context.Context, func()) (event.Result, error) { return event.Result{}, nil }); err == nil {
		t.Fatal("function event payload accepted")
	}
}

func TestValidationResultsCannotMutateStateOrUseMutationEndpoints(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	var html bytes.Buffer
	if err = app.Document(antgo.PageProps{}).Render(context.Background(), &html); err != nil {
		t.Fatal(err)
	}
	raw := strings.Split(strings.Split(html.String(), `id="antgo-config">`)[1], `</script>`)[0]
	page, err := protocol.Decode[protocol.PageConfig]("PageConfig", []byte(raw))
	if err != nil {
		t.Fatal(err)
	}
	for _, test := range []struct {
		name   string
		kind   event.Kind
		result event.Result
		status int
	}{
		{"messages", event.Validation, event.Result{Validation: &event.ValidationResult{}}, 200},
		{"mutation kind", event.Mutation, event.Result{Validation: &event.ValidationResult{}}, 500},
		{"commands", event.Validation, event.Result{Validation: &event.ValidationResult{}, Commands: []event.Command{event.NewCommand("model.set", "any", true)}}, 500},
		{"fragments", event.Validation, event.Result{Validation: &event.ValidationResult{}, Fragments: []event.Fragment{event.Replace("any")}}, 500},
	} {
		t.Run(test.name, func(t *testing.T) {
			endpoint, err := event.NewEndpoint[change]("/validation", func(context.Context, change) (event.Result, error) { return test.result, nil }, event.WithKind(test.kind))
			if err != nil {
				t.Fatal(err)
			}
			data, err := endpoint.Binding().JSON(context.Background())
			if err != nil {
				t.Fatal(err)
			}
			binding, err := protocol.Decode[protocol.Binding]("Binding", data)
			if err != nil {
				t.Fatal(err)
			}
			envelope := protocol.Envelope{Protocol: protocol.Version, Build: page.Build, Scope: page.Scope, Request: "request", Instance: "instance", Event: "check", Sequence: 1, Schema: *binding.Schema, Regions: map[string]int{}, Data: json.RawMessage(`{"value":"ok"}`)}
			body, err := json.Marshal(envelope)
			if err != nil {
				t.Fatal(err)
			}
			request := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(body))
			request.Header.Set("Content-Type", "application/json")
			response := httptest.NewRecorder()
			app.EventHandler(endpoint).ServeHTTP(response, request)
			if response.Code != test.status {
				t.Fatal(response.Code, response.Body.String())
			}
			if response.Code == 200 {
				result, err := protocol.Decode[protocol.Response]("Response", response.Body.Bytes())
				if err != nil || result.Validation == nil || result.Validation.Errors == nil || len(result.Validation.Errors) != 0 {
					t.Fatal(response.Body.String(), err)
				}
			}
		})
	}
}
