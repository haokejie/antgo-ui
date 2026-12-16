package event_test

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/radiocontext"
	"io"
	"net/http/httptest"
	"testing"
)

func TestRadioTargetContextAdmissionAndExplicitClear(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	bundle, err := assets.Load()
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	seen := []string{}
	body := func(id string) templ.Component {
		return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			current := radiocontext.Current(ctx)
			if id == "member" {
				if current == nil || current.Owner != "parent-group" || current.Value.Kind != "string" || string(current.Value.Scalar) != `"b"` {
					t.Fatalf("target context lost: %+v", current)
				}
				seen = append(seen, current.Owner)
				return radio.Choice(radio.GroupOption[string]{ID: "new-child", Value: "b", Label: antgo.Text("b")}).Render(ctx, w)
			}
			if current != nil {
				t.Fatalf("Radio owner leaked into empty target: %+v", current)
			}
			seen = append(seen, "none")
			return radio.New(radio.Props{ID: "independent"}).Render(ctx, w)
		})
	}
	endpoint, err := event.NewEndpoint[input.Change]("/radio-target", func(context.Context, input.Change) (event.Result, error) {
		calls++
		return event.Result{Fragments: []event.Fragment{event.Replace("member", body("member")), event.Replace("free", body("free"))}}, nil
	}, event.WithRegions("member", "free"))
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
	run := func(mutate func(*protocol.RadioContext)) int {
		targets := map[string]int{"member": 1, "free": 1}
		ctx := rootThemeContext(targets)
		frame := protocol.RadioContext{Owner: "parent-group", Prefix: "ant-radio", Name: ptrString("same-name"), Item: protocol.Codec{Kind: "string"}, Value: protocol.ComputedValue{Kind: "string", Scalar: json.RawMessage(`"b"`)}, OptionType: "button", InForm: true}
		if mutate != nil {
			mutate(&frame)
		}
		ctx.Layouts["member"] = protocol.LayoutContext{Radio: &frame}
		payload, err := json.Marshal(protocol.Envelope{Protocol: protocol.Version, Build: bundle.Build(), Scope: "page", Request: "request", Instance: "controller", Event: "change", Schema: *binding.Schema, Sequence: 1, Regions: targets, Data: json.RawMessage(`{"value":"replace"}`), Context: ctx})
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(payload))
		req.Header.Set("Content-Type", "application/json")
		res := httptest.NewRecorder()
		app.EventHandler(endpoint).ServeHTTP(res, req)
		if mutate == nil && res.Code != 200 {
			t.Fatalf("%d %s", res.Code, res.Body.String())
		}
		return res.Code
	}
	for name, mutate := range map[string]func(*protocol.RadioContext){
		"NaN": func(c *protocol.RadioContext) {
			n := "NaN"
			c.Item = protocol.Codec{Kind: "value"}
			c.Value = protocol.ComputedValue{Kind: "number", Number: &n}
		},
		"Infinity": func(c *protocol.RadioContext) {
			n := "Infinity"
			c.Item = protocol.Codec{Kind: "number"}
			c.Value = protocol.ComputedValue{Kind: "number", Number: &n}
		},
		"unsafe": func(c *protocol.RadioContext) {
			n := "9007199254740992"
			c.Item = protocol.Codec{Kind: "value"}
			c.Value = protocol.ComputedValue{Kind: "number", Number: &n}
		},
		"owner":  func(c *protocol.RadioContext) { c.Owner = "" },
		"prefix": func(c *protocol.RadioContext) { c.Prefix = "bad space" },
		"codec":  func(c *protocol.RadioContext) { c.Item.Kind = "object" },
		"selected": func(c *protocol.RadioContext) {
			c.Value = protocol.ComputedValue{Kind: "boolean", Scalar: json.RawMessage(`false`)}
		},
	} {
		t.Run(name, func(t *testing.T) {
			if code := run(mutate); code != 400 {
				t.Fatal(code)
			}
		})
	}
	if calls != 0 {
		t.Fatal("invalid capsule reached business handler")
	}
	run(nil)
	if calls != 1 || len(seen) != 2 || seen[0] != "parent-group" || seen[1] != "none" {
		t.Fatal(calls, seen)
	}
}
func ptrString(s string) *string { return &s }
