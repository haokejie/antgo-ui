package event_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/floatcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"io"
	"net/http/httptest"
	"testing"
)

func TestFloatGroupFragmentRestoresAndClearsPresentation(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	bundle, err := assets.Load()
	if err != nil {
		t.Fatal(err)
	}
	calls, rendered := 0, 0
	body := func(grouped bool) templ.Component {
		return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			frame := floatcontext.Current(ctx)
			if grouped {
				if frame == nil || frame.Shape != "square" || frame.Individual || frame.ClassNames["icon"] != "group-icon" || frame.Styles[0].Order[0] != "font-size" {
					t.Fatalf("group context lost: %+v", frame)
				}
			} else if frame != nil {
				t.Fatal("group context leaked into an independent Region")
			}
			rendered++
			return antgo.Text("replaced").Render(ctx, w)
		})
	}
	endpoint, err := event.NewEndpoint[struct{}]("/float-context", func(context.Context, struct{}) (event.Result, error) {
		calls++
		return event.Result{Fragments: []event.Fragment{event.Replace("grouped", body(true)), event.Replace("free", body(false))}}, nil
	}, event.WithRegions("grouped", "free"))
	if err != nil {
		t.Fatal(err)
	}
	raw, err := endpoint.Binding().JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	binding, err := protocol.Decode[protocol.Binding]("Binding", raw)
	if err != nil {
		t.Fatal(err)
	}
	run := func(shape string) int {
		targets := map[string]int{"grouped": 1, "free": 1}
		ctx := rootThemeContext(targets)
		ctx.Layouts["grouped"] = protocol.LayoutContext{FloatGroup: &protocol.FloatGroupContext{Shape: shape, Individual: false, ClassNames: map[string]string{"icon": "group-icon"}, Styles: []protocol.SemanticStyle{{Part: "root", Properties: map[string]string{"font-size": "18px", "font": "12px serif"}, Order: []string{"font-size", "font"}}}}}
		payload, err := json.Marshal(protocol.Envelope{Protocol: protocol.Version, Build: bundle.Build(), Scope: "page", Request: "request", Instance: "controller", Event: "click", Schema: *binding.Schema, Sequence: 1, Regions: targets, Data: json.RawMessage(`{}`), Context: ctx})
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(payload))
		req.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		app.EventHandler(endpoint).ServeHTTP(response, req)
		if shape == "square" && response.Code != 200 {
			t.Fatalf("%d %s", response.Code, response.Body.String())
		}
		return response.Code
	}
	if run("round") != 400 || calls != 0 {
		t.Fatal("invalid presentation reached business code")
	}
	run("square")
	if calls != 1 || rendered != 2 {
		t.Fatal(calls, rendered)
	}
}
