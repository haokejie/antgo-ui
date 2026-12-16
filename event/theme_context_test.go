package event_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http/httptest"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

func TestInvalidThemeContextNeverInvokesBusinessHandler(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	bundle, err := assets.Load()
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	endpoint, err := event.NewEndpoint[input.Change]("/theme-context", func(context.Context, input.Change) (event.Result, error) { calls++; return event.Result{}, nil }, event.WithRegions("target"))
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
	cases := map[string]func(*protocol.ThemeContext){"invalid common prefix": func(c *protocol.ThemeContext) { value := "bad space"; c.Scopes[0].Config.PrefixCls = &value }, "invalid wave expression": func(c *protocol.ThemeContext) {
		c.Scopes[0].Config.Wave = &protocol.WaveConfig{TriggerType: "click", ShowEffect: &protocol.WaveEffect{Layers: []protocol.WaveLayer{{
			Style: map[string]string{}, Styles: map[string]protocol.Expression{}, Keyframes: []protocol.WaveKeyframe{},
			When: &protocol.Expression{Op: "previous"}, Duration: protocol.Expression{Op: "literal", Value: json.RawMessage(`0`)}, Delay: protocol.Expression{Op: "literal", Value: json.RawMessage(`0`)}, Easing: protocol.Expression{Op: "literal", Value: json.RawMessage(`"linear"`)}, Iterations: 1,
		}}}}
	}, "invalid icon prefix": func(c *protocol.ThemeContext) { value := "bad icon"; c.Scopes[0].Config.IconPrefixCls = &value }, "invalid locale": func(c *protocol.ThemeContext) {
		c.Scopes[0].Config.Locale = &protocol.LocaleSpec{Name: "zh_CN", Data: map[string]json.RawMessage{"global": json.RawMessage(`{"close":false}`)}}
	}, "registry mismatch": func(c *protocol.ThemeContext) { c.Registry = "old" }, "root cycle": func(c *protocol.ThemeContext) { c.Scopes[0].Parent = "antgo-theme-root" }, "missing Region": func(c *protocol.ThemeContext) { delete(c.Regions, "target") }, "missing origin": func(c *protocol.ThemeContext) { c.Origin = "missing" }, "invalid revision": func(c *protocol.ThemeContext) { c.Revisions["antgo-theme-root"] = 0 }, "invalid token": func(c *protocol.ThemeContext) {
		c.Scopes[0].Spec.Token = map[string]json.RawMessage{"colorPrimary": json.RawMessage(`"invalid"`)}
	}}
	for name, mutate := range cases {
		t.Run(name, func(t *testing.T) {
			ctx := rootThemeContext(map[string]int{"target": 1})
			mutate(ctx)
			body, _ := json.Marshal(protocol.Envelope{Protocol: protocol.Version, Build: bundle.Build(), Scope: "page", Request: "request", Instance: "controller", Event: "change", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{"target": 1}, Data: json.RawMessage(`{"value":"test"}`), Context: ctx})
			request := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(body))
			request.Header.Set("Content-Type", "application/json")
			response := httptest.NewRecorder()
			app.EventHandler(endpoint).ServeHTTP(response, request)
			if response.Code != 400 {
				t.Fatalf("status %d: %s", response.Code, response.Body.String())
			}
		})
	}
	if calls != 0 {
		t.Fatal("unvalidated display context reached business handler")
	}
}
func TestFragmentUsesDeclaredTargetThemeNotOrigin(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	bundle, err := assets.Load()
	if err != nil {
		t.Fatal(err)
	}
	var captured string
	body := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, err := config.ScopeID(ctx)
		if err != nil {
			return err
		}
		captured = scope
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		if settings.IconPrefixCls != "glyph" || settings.ComponentSize != config.Medium {
			t.Error("target icon prefix/medium size lost")
		}
		if settings.Wave == nil || string(settings.Wave.TriggerType) != "pointerdown" || settings.Wave.ShowEffect == nil || len(settings.Wave.ShowEffect.Layers) != 0 {
			t.Error("target Wave object lost")
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		if resolved.Token["borderRadius"] != float64(0) {
			t.Error("target token override lost")
		}
		return input.New(input.Props{ID: "scoped-input"}).Render(ctx, w)
	})
	endpoint, err := event.NewEndpoint[input.Change]("/theme-target", func(context.Context, input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("target", body)}}, nil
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
	ctx := rootThemeContext(map[string]int{"target": 1})
	ctx.Scopes = append(ctx.Scopes, protocol.ThemeDefinition{Id: "local", Parent: "antgo-theme-root", Config: protocol.ConfigSpec{IconPrefixCls: func() *string { v := "glyph"; return &v }(), Size: func() *string { v := "medium"; return &v }(), Wave: &protocol.WaveConfig{TriggerType: "pointerdown", ShowEffect: &protocol.WaveEffect{Layers: []protocol.WaveLayer{}}}}, Spec: protocol.ThemeSpec{Token: map[string]json.RawMessage{"borderRadius": json.RawMessage(`0`)}}})
	ctx.Revisions["local"] = 2
	ctx.Regions["target"] = "local"
	encoded, _ := json.Marshal(protocol.Envelope{Protocol: protocol.Version, Build: bundle.Build(), Scope: "page", Request: "r1", Instance: "controller", Event: "change", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{"target": 1}, Data: json.RawMessage(`{"value":"test"}`), Context: ctx})
	request := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(encoded))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	app.EventHandler(endpoint).ServeHTTP(response, request)
	if response.Code != 200 || captured != "local" {
		t.Fatalf("scope %s status %d %s", captured, response.Code, response.Body.String())
	}
}
