package event_test

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/assets"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestFragmentsRenderOnceWithManifestResources(t *testing.T) {
	app, err := antgo.New(antgo.Options{AssetPrefix: "/nested/assets/"})
	if err != nil {
		t.Fatal(err)
	}
	bundle, err := assets.Load()
	if err != nil {
		t.Fatal(err)
	}
	calls := 0
	content := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		return input.New(input.Props{ID: "late-input"}).Render(ctx, w)
	})
	endpoint, err := event.NewEndpoint[input.Change]("/replace", func(context.Context, input.Change) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("target", content)}}, nil
	}, event.WithRegions("target"))
	if err != nil {
		t.Fatal(err)
	}
	bindingJSON, err := endpoint.Binding().JSON(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	binding, err := protocol.Decode[protocol.Binding]("Binding", bindingJSON)
	if err != nil {
		t.Fatal(err)
	}
	envelope := protocol.Envelope{Protocol: protocol.Version, Build: bundle.Build(), Scope: "page-test", Request: "request-1", Instance: "controller", Event: "input.change", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{"target": 4}, Data: json.RawMessage(`{"value":"new"}`)}
	envelope.Context = rootThemeContext(envelope.Regions)
	request, _ := json.Marshal(envelope)
	rr := httptest.NewRecorder()
	req := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(request))
	req.Header.Set("Content-Type", "application/json")
	app.EventHandler(endpoint).ServeHTTP(rr, req)
	if rr.Code != 200 {
		t.Fatal(rr.Code, rr.Body.String())
	}
	response, err := protocol.Decode[protocol.Response]("Response", rr.Body.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || len(response.Fragments) != 1 {
		t.Fatalf("render count=%d fragments=%d", calls, len(response.Fragments))
	}
	fragment := response.Fragments[0]
	if fragment.Previous != 4 || fragment.Revision != 5 || !strings.Contains(fragment.Html, "late-input") {
		t.Fatalf("fragment mismatch: %+v", fragment)
	}
	for _, resource := range response.Resources {
		if resource.Build != bundle.Build() {
			t.Fatal("wrong resource build")
		}
		for _, asset := range append(resource.Js, resource.Css...) {
			assetResponse := httptest.NewRecorder()
			app.Assets().ServeHTTP(assetResponse, httptest.NewRequest("GET", asset.Url, nil))
			sum := sha256.Sum256(assetResponse.Body.Bytes())
			if assetResponse.Code != 200 || hex.EncodeToString(sum[:]) != asset.Sha256 || !strings.HasPrefix(asset.Url, "/nested/assets/") {
				t.Fatalf("resource mismatch %s", asset.Url)
			}
		}
	}
}

func TestInvalidFragmentDoesNotReturnPartialJSON(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	bundle, err := assets.Load()
	if err != nil {
		t.Fatal(err)
	}
	for name, fragment := range map[string]event.Fragment{
		"undeclared": event.Replace("undeclared", antgo.Text("not allowed")),
		"render failure": event.Replace("target", templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
			_, _ = io.WriteString(w, "partial fragment")
			return errors.New("render failed")
		})),
		"script": event.Replace("target", templ.Raw(`<script>alert(1)</script>`)),
	} {
		t.Run(name, func(t *testing.T) {
			endpoint, err := event.NewEndpoint[input.Change]("/replace", func(context.Context, input.Change) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{fragment}}, nil
			}, event.WithRegions("target"))
			if err != nil {
				t.Fatal(err)
			}
			bindingJSON, _ := endpoint.Binding().JSON(context.Background())
			binding, err := protocol.Decode[protocol.Binding]("Binding", bindingJSON)
			if err != nil {
				t.Fatal(err)
			}
			envelope := protocol.Envelope{Protocol: protocol.Version, Build: bundle.Build(), Scope: "page-test", Request: "r1", Instance: "controller", Event: "input.change", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{"target": 1}, Data: json.RawMessage(`{"value":"new"}`)}
			envelope.Context = rootThemeContext(envelope.Regions)
			data, _ := json.Marshal(envelope)
			rr := httptest.NewRecorder()
			req := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(data))
			req.Header.Set("Content-Type", "application/json")
			app.EventHandler(endpoint).ServeHTTP(rr, req)
			if rr.Code != 500 || strings.Contains(rr.Body.String(), `"fragments"`) || strings.Contains(rr.Body.String(), "partial fragment") {
				t.Fatalf("partial success returned: %d %s", rr.Code, rr.Body.String())
			}
		})
	}
}

func rootThemeContext(regions map[string]int) *protocol.ThemeContext {
	contexts := map[string]string{}
	for id := range regions {
		contexts[id] = "antgo-theme-root"
	}
	layouts := map[string]protocol.LayoutContext{}
	for id := range contexts {
		layouts[id] = protocol.LayoutContext{}
	}
	return &protocol.ThemeContext{Layouts: layouts, Registry: (*theme.Registry)(nil).Stamp(), Origin: "antgo-theme-root", Regions: contexts, Revisions: map[string]int{"antgo-theme-root": 1}, Scopes: []protocol.ThemeDefinition{{Id: "antgo-theme-root", Spec: protocol.ThemeSpec{}}}}
}
