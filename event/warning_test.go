package event_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"io"
	"net/http/httptest"
	"testing"
)

func TestFragmentDevelopmentDiagnosticsRestoreAndFailureBoundary(t *testing.T) {
	for _, development := range []bool{true, false} {
		t.Run(fmt.Sprint(development), func(t *testing.T) {
			var got []antgo.Warning
			app, err := antgo.New(antgo.Options{Development: development, WarningHandler: func(w antgo.Warning) { got = append(got, w) }})
			if err != nil {
				t.Fatal(err)
			}
			endpoint, err := event.NewEndpoint[input.Change]("/warning-test", func(_ context.Context, v input.Change) (event.Result, error) {
				children := []templ.Component{switcher.New(switcher.Props{ID: "warn-switch", Size: switcher.Default})}
				if v.Value == "fail" {
					children = append(children, templ.ComponentFunc(func(context.Context, io.Writer) error { return fmt.Errorf("render fault") }))
				}
				return event.Result{Fragments: []event.Fragment{event.Replace("target", children...)}}, nil
			}, event.WithRegions("target"))
			if err != nil {
				t.Fatal(err)
			}
			raw, _ := endpoint.Binding().JSON(context.Background())
			binding, err := protocol.Decode[protocol.Binding]("Binding", raw)
			if err != nil {
				t.Fatal(err)
			}
			bundle, err := assets.Load()
			if err != nil {
				t.Fatal(err)
			}
			for _, mode := range []string{"fail", "ok", "ok"} {
				display := rootThemeContext(map[string]int{"target": 1})
				strict := false
				display.Scopes[0].Config.Warning = &protocol.WarningConfig{Strict: &strict}
				data, _ := json.Marshal(protocol.Envelope{Protocol: protocol.Version, Build: bundle.Build(), Scope: "page", Request: "r", Instance: "controller", Event: "change", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{"target": 1}, Data: json.RawMessage(`{"value":"` + mode + `"}`), Context: display})
				request := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(data))
				request.Header.Set("Content-Type", "application/json")
				response := httptest.NewRecorder()
				app.EventHandler(endpoint).ServeHTTP(response, request)
				expected := 200
				if mode == "fail" {
					expected = 500
				}
				if response.Code != expected {
					t.Fatalf("status %d %s", response.Code, response.Body.String())
				}
				if mode == "fail" && len(got) != 0 {
					t.Fatal("failed fragment leaked diagnostic")
				}
				if mode == "ok" && bytes.Contains(response.Body.Bytes(), []byte(`warnings`)) != development {
					t.Fatalf("development payload=%v: %s", development, response.Body.String())
				}
			}
			expected := 0
			if development {
				expected = 2
			}
			if len(got) != expected {
				t.Fatalf("per-response isolation: %+v", got)
			}
			for _, w := range got {
				if w.Level != "warn" || len(w.Deprecated["Switch"]) != 1 {
					t.Fatalf("lost restored strict=false: %+v", w)
				}
			}
		})
	}
}
