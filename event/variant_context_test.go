package event_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/tooltipcontext"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"net/http/httptest"
	"testing"

	"github.com/a-h/templ"
)

func TestVariantRegionAdmissionAndUniqueProviderOrigin(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	bundle, err := assets.Load()
	if err != nil {
		t.Fatal(err)
	}
	for _, origin := range []string{"", "borderless"} {
		t.Run("origin-"+origin, func(t *testing.T) {
			calls, renders := 0, 0
			body := func(form bool) templ.Component {
				return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
					renders++
					value := variantcontext.Current(ctx)
					if form {
						if value == nil || value.Owner != "target-form" || value.Variant != "filled" {
							t.Fatalf("target Form context lost: %+v", value)
						}
						provider := variantcontext.Current(tooltipcontext.Provider(ctx))
						if origin == "" && provider != nil {
							t.Fatalf("trigger Form leaked into provider origin: %+v", provider)
						}
						if origin != "" && (provider == nil || provider.Owner != "provider-form" || provider.Variant != origin) {
							t.Fatalf("provider origin lost: %+v", provider)
						}
					} else if value != nil {
						t.Fatalf("Form context leaked into free target: %+v", value)
					}
					return input.New(input.Props{}).Render(ctx, w)
				})
			}
			ep, err := event.NewEndpoint[input.Change]("/variant-context", func(context.Context, input.Change) (event.Result, error) {
				calls++
				return event.Result{Fragments: []event.Fragment{event.Replace("inside", body(true)), event.Replace("outside", body(false))}}, nil
			}, event.WithRegions("inside", "outside"))
			if err != nil {
				t.Fatal(err)
			}
			raw, err := ep.Binding().JSON(context.Background())
			if err != nil {
				t.Fatal(err)
			}
			binding, err := protocol.Decode[protocol.Binding]("Binding", raw)
			if err != nil {
				t.Fatal(err)
			}
			run := func(mutate func(*protocol.LayoutContext)) int {
				targets := map[string]int{"inside": 1, "outside": 1}
				ctx := rootThemeContext(targets)
				provider := protocol.TooltipProviderContext{Theme: "antgo-theme-root"}
				if origin != "" {
					provider.FormVariant = &protocol.FormVariantContext{Owner: "provider-form", Variant: origin}
				}
				frame := protocol.LayoutContext{FormVariant: &protocol.FormVariantContext{Owner: "target-form", Variant: "filled"}, TooltipUnique: "explicit:variant-provider", TooltipProvider: &provider}
				if mutate != nil {
					mutate(&frame)
				}
				ctx.Layouts["inside"] = frame
				data, err := json.Marshal(protocol.Envelope{Protocol: protocol.Version, Build: bundle.Build(), Scope: "page", Request: "request", Instance: "control", Event: "change", Schema: *binding.Schema, Sequence: 1, Regions: targets, Data: json.RawMessage(`{"value":"update"}`), Context: ctx})
				if err != nil {
					t.Fatal(err)
				}
				req := httptest.NewRequest("POST", ep.Path(), bytes.NewReader(data))
				req.Header.Set("Content-Type", "application/json")
				res := httptest.NewRecorder()
				app.EventHandler(ep).ServeHTTP(res, req)
				if mutate == nil && res.Code != 200 {
					t.Fatalf("%d %s", res.Code, res.Body.String())
				}
				return res.Code
			}
			for name, mutate := range map[string]func(*protocol.LayoutContext){
				"target-owner": func(c *protocol.LayoutContext) { c.FormVariant.Owner = "" },
				"target-enum":  func(c *protocol.LayoutContext) { c.FormVariant.Variant = "invalid" },
				"provider-owner": func(c *protocol.LayoutContext) {
					c.TooltipProvider.FormVariant = &protocol.FormVariantContext{Variant: "filled"}
				},
				"provider-enum": func(c *protocol.LayoutContext) {
					c.TooltipProvider.FormVariant = &protocol.FormVariantContext{Owner: "f", Variant: "invalid"}
				},
			} {
				t.Run(name, func(t *testing.T) {
					if code := run(mutate); code != 400 {
						t.Fatal(code)
					}
				})
			}
			if calls != 0 || renders != 0 {
				t.Fatal("invalid presentation reached business or render")
			}
			run(nil)
			if calls != 1 || renders != 2 {
				t.Fatal(calls, renders)
			}
		})
	}
}

func TestUniquePreparedScopeFragmentOwnership(t *testing.T) {
	for _, nested := range []bool{false, true} {
		t.Run(fmt.Sprint(nested), func(t *testing.T) {
			app, err := antgo.New(antgo.Options{})
			if err != nil {
				t.Fatal(err)
			}
			bundle, err := assets.Load()
			if err != nil {
				t.Fatal(err)
			}
			title := config.Provider(config.Props{Theme: &theme.Config{Token: theme.Token{"fontSize": 13}}}, input.New(input.Props{ID: "scoped-title-input"}))
			owner := "inside"
			if nested {
				title = antgo.Region("nested-title", title)
				owner = "nested-title"
			}
			ep, err := event.NewEndpoint[input.Change]("/scoped-title", func(context.Context, input.Change) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("inside", tooltip.New(tooltip.Props{ID: "scoped-trigger", Title: content.View(title)}))}}, nil
			}, event.WithRegions("inside"))
			if err != nil {
				t.Fatal(err)
			}
			bindingRaw, err := ep.Binding().JSON(t.Context())
			if err != nil {
				t.Fatal(err)
			}
			binding, err := protocol.Decode[protocol.Binding]("Binding", bindingRaw)
			if err != nil {
				t.Fatal(err)
			}
			targets := map[string]int{"inside": 1}
			ctx := rootThemeContext(targets)
			ctx.Layouts["inside"] = protocol.LayoutContext{TooltipUnique: "explicit:scope-provider", TooltipProvider: &protocol.TooltipProviderContext{Theme: "antgo-theme-root"}}
			raw, err := json.Marshal(protocol.Envelope{Protocol: protocol.Version, Build: bundle.Build(), Scope: "page", Request: "request", Instance: "control", Event: "change", Schema: *binding.Schema, Sequence: 1, Regions: targets, Data: json.RawMessage(`{"value":"update"}`), Context: ctx})
			if err != nil {
				t.Fatal(err)
			}
			req := httptest.NewRequest("POST", ep.Path(), bytes.NewReader(raw))
			req.Header.Set("Content-Type", "application/json")
			res := httptest.NewRecorder()
			app.EventHandler(ep).ServeHTTP(res, req)
			if res.Code != 200 {
				t.Fatalf("%d %s", res.Code, res.Body.String())
			}
			response, err := protocol.Decode[protocol.Response]("Response", res.Body.Bytes())
			if err != nil {
				t.Fatal(err)
			}
			if len(response.Fragments) != 1 || len(response.Fragments[0].Themes) != 1 {
				t.Fatalf("prepared scope lost from target transport: fragments=%d themes=%d", len(response.Fragments), len(response.Fragments[0].Themes))
			}
			scope := response.Fragments[0].Themes[0].Definition
			if scope.Owner != owner || scope.Parent != "antgo-theme-root" {
				t.Fatalf("wrong owner/origin: %+v", scope)
			}
		})
	}
}
