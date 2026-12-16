package config_test

import (
	"bytes"
	"context"
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tabs"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"net/http/httptest"
	"regexp"
	"testing"
)

func TestTabsProviderIndicatorRestoreRejectsUnsupportedScaleBeforeHandler(t *testing.T) {
	app, e := antgo.New(antgo.Options{})
	if e != nil {
		t.Fatal(e)
	}
	component := tabs.New(tabs.Props{ID: "restored-tabs", Items: []tabs.Item{{Key: "a", Label: content.Text("A"), Body: content.Text("Panel")}}})
	page, e := app.Prepare(t.Context(), antgo.PageProps{Config: config.Props{Tabs: &config.TabsConfig{Indicator: &config.TabsIndicator{Size: option.Some(13.0), Align: "end"}}}}, antgo.Region("target", component))
	if e != nil {
		t.Fatal(e)
	}
	var scripts bytes.Buffer
	if e = page.Scripts().Render(t.Context(), &scripts); e != nil {
		t.Fatal(e)
	}
	match := regexp.MustCompile(`(?s)<script[^>]*id="antgo-config"[^>]*>(.*?)</script>`).FindSubmatch(scripts.Bytes())
	if len(match) != 2 {
		t.Fatal("missing config")
	}
	data, e := protocol.Decode[protocol.PageConfig]("PageConfig", match[1])
	if e != nil {
		t.Fatal(e)
	}
	calls := 0
	endpoint, e := event.NewEndpoint[input.Change]("/tabs-restore", func(ctx context.Context, _ input.Change) (event.Result, error) {
		calls++
		current, e := config.CurrentConfig(ctx)
		if e != nil {
			return event.Result{}, e
		}
		if current.Tabs == nil || current.Tabs.Indicator == nil {
			t.Fatal("missing restored defaults")
		}
		if size, ok := current.Tabs.Indicator.Size.Get(); !ok || size != 13 || current.Tabs.Indicator.Align != "end" {
			t.Error("numeric provider indicator changed during restore")
		}
		return event.Result{Fragments: []event.Fragment{event.Replace("target", component)}}, nil
	}, event.WithRegions("target"))
	if e != nil {
		t.Fatal(e)
	}
	raw, e := endpoint.Binding().JSON(context.Background())
	if e != nil {
		t.Fatal(e)
	}
	binding, e := protocol.Decode[protocol.Binding]("Binding", raw)
	if e != nil {
		t.Fatal(e)
	}
	root := data.Themes[0].Definition
	display := protocol.ThemeContext{Registry: data.ThemeRuntime.Stamp, Origin: root.Id, Regions: map[string]string{"target": root.Id}, Layouts: map[string]protocol.LayoutContext{"target": {}}, Revisions: map[string]int{root.Id: 1}, Scopes: []protocol.ThemeDefinition{root}}
	for _, mode := range []string{"numeric", "scale-only", "size-and-scale"} {
		payload, e := json.Marshal(protocol.Envelope{Protocol: protocol.Version, Build: data.Build, Scope: data.Scope, Request: "tabs-request", Instance: "tabs-origin", Event: "change", Schema: *binding.Schema, Sequence: 1, Regions: map[string]int{"target": 1}, Data: json.RawMessage(`{"value":"next"}`), Context: &display})
		if e != nil {
			t.Fatal(e)
		}
		var wire map[string]any
		if e = json.Unmarshal(payload, &wire); e != nil {
			t.Fatal(e)
		}
		if mode != "numeric" {
			frame := wire["context"].(map[string]any)
			scopes := frame["scopes"].([]any)
			spec := scopes[0].(map[string]any)["config"].(map[string]any)
			indicator := spec["tabs"].(map[string]any)["indicator"].(map[string]any)
			indicator["scale"] = map[string]any{"factor": .5, "offset": 0}
			if mode == "scale-only" {
				delete(indicator, "size")
			}
		}
		payload, e = json.Marshal(wire)
		if e != nil {
			t.Fatal(e)
		}
		request := httptest.NewRequest("POST", endpoint.Path(), bytes.NewReader(payload))
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		app.EventHandler(endpoint).ServeHTTP(response, request)
		wanted := 200
		if mode != "numeric" {
			wanted = 400
		}
		if response.Code != wanted || calls != 1 {
			t.Fatalf("mode=%s status=%d want=%d handlerCalls=%d body=%s", mode, response.Code, wanted, calls, response.Body.String())
		}
	}
}
