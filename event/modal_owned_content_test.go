package event_test

import (
	"context"
	"io"
	"net/http"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/state"
)

func TestModalStaticGoContentUsesRootConfigurationForSSRAndHTTP(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	renders := 0
	child := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		renders++
		return input.New(input.Props{ID: "static-modal-input", Bind: state.Bind(state.New("static-modal-note", "seed"))}).Render(ctx, w)
	})
	props := modal.MethodProps{Key: key.String("root-dialog"), Content: content.View(child)}
	endpoint, err := event.NewEndpoint("/static-modal", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Commands: []event.Command{modal.Info(props)}}, nil
	})
	if err != nil {
		t.Fatal(err)
	}
	root := config.Props{PrefixCls: "root", IconPrefixCls: "root-icon", Modal: &config.ModalConfig{InfoIcon: content.Text("Root icon")}}
	local := config.Props{ID: "modal-local-trigger", PrefixCls: "widget", Direction: config.RTL, Modal: &config.ModalConfig{InfoIcon: content.Text("Local icon")}}
	page, err := app.Prepare(t.Context(), antgo.PageProps{Config: root}, config.Provider(local,
		space.Compact(space.CompactProps{Size: config.Small},
			button.New(button.Props{ID: "static-modal-local", OnClick: event.Do[button.Click](modal.Info(props), modal.DestroyAll())}),
			button.New(button.Props{ID: "static-modal-http", OnClick: endpoint.Binding()}),
		)))
	if err != nil {
		t.Fatal(err)
	}
	markup := ownedContentHTML(t, page.Body())
	if renders != 1 || strings.Count(markup, `data-antgo-component="modal-service"`) != 1 || !strings.Contains(markup, "root-input") || !strings.Contains(markup, "Root icon") || strings.Contains(markup, "Local icon") {
		t.Fatalf("static SSR source used local context or rendered twice: renders=%d", renders)
	}
	if ownedContentAttribute(t, markup, modal.StaticHolderID, "data-antgo-theme") != config.RootScope || ownedContentAttribute(t, markup, "static-modal-input", "data-antgo-theme") != config.RootScope {
		t.Fatal("static source did not use root theme")
	}
	buttonConfig, err := protocol.Decode[protocol.ButtonConfig]("ButtonConfig", []byte(ownedContentAttribute(t, markup, "static-modal-http", "data-antgo-props")))
	if err != nil || buttonConfig.OnClick == nil || buttonConfig.OnClick.Schema == nil {
		t.Fatal("missing HTTP trigger binding", err)
	}
	configurationJSON := regexp.MustCompile(`(?s)<script[^>]*\sid="antgo-config"[^>]*>(.*?)</script>`).FindStringSubmatch(ownedContentHTML(t, page.Scripts()))
	if len(configurationJSON) != 2 {
		t.Fatal("missing initial configuration")
	}
	pageConfig, err := protocol.Decode[protocol.PageConfig]("PageConfig", []byte(configurationJSON[1]))
	if err != nil {
		t.Fatal(err)
	}
	scopes, revisions := []protocol.ThemeDefinition{}, map[string]int{}
	for _, scope := range pageConfig.Themes {
		scopes = append(scopes, scope.Definition)
		revisions[scope.Definition.Id] = 1
	}
	display := rootThemeContext(map[string]int{})
	display.Scopes, display.Revisions, display.Origin = scopes, revisions, ownedContentAttribute(t, markup, "static-modal-http", "data-antgo-theme")
	display.OriginLayout = &protocol.LayoutContext{Compact: &protocol.CompactContext{Size: "small", Orientation: "horizontal", First: true, Last: true}}
	response := ownedContentRequest(t, app.EventHandler(endpoint), endpoint.Path(), protocol.Envelope{
		Protocol: protocol.Version, Build: pageConfig.Build, Scope: pageConfig.Scope,
		Request: "static-modal-request", Instance: "static-modal-http", Event: "button.click",
		Schema: *buttonConfig.OnClick.Schema, Sequence: 1, Regions: map[string]int{},
		Data: []byte(`{"altKey":false,"ctrlKey":false,"metaKey":false,"shiftKey":false,"button":0}`), Context: display,
	})
	if response.Code != http.StatusOK {
		t.Fatalf("static HTTP failed: %d %s", response.Code, response.Body.String())
	}
	result, err := protocol.Decode[protocol.Response]("Response", response.Body.Bytes())
	if err != nil || len(result.Operations) != 1 {
		t.Fatal("missing static operation", err)
	}
	opened, err := protocol.Decode[protocol.ModalServiceOpen]("ModalServiceOpen", result.Operations[0].Data)
	if err != nil || opened.Prepared == nil || opened.Item == nil {
		t.Fatal("missing prepared modal content", err)
	}
	prepared := opened.Prepared
	if renders != 2 || prepared.Owner != modal.MethodContentOwner(modal.StaticHolderID, props.Key) || len(prepared.Models) != 1 || prepared.Models[0].Name != "static-modal-note" || !strings.Contains(prepared.Html, "root-input") || !strings.Contains(prepared.Html, "Root icon") || strings.Contains(prepared.Html, "Local icon") || strings.Contains(prepared.Html, "widget-modal") || strings.Contains(prepared.Html, "data-antgo-compact=") {
		t.Fatal("static HTTP content inherited its trigger or lost owned models")
	}
	foundInput := false
	for _, resource := range result.Resources {
		if resource.Id == "input" && resource.Build == pageConfig.Build && len(resource.Js) > 0 {
			foundInput = true
		}
	}
	if !foundInput || len(result.Fragments) != 0 || result.Region != "" || result.Revision != 0 {
		t.Fatal("owned modal content lost resources or acquired a Region revision")
	}
}
