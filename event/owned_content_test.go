package event_test

import (
	"bytes"
	"context"
	"encoding/json"
	"html"
	"io"
	"net/http"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

func ownedContentHTML(t *testing.T, child templ.Component) string {
	t.Helper()
	var buffer bytes.Buffer
	if err := child.Render(t.Context(), &buffer); err != nil {
		t.Fatal(err)
	}
	return buffer.String()
}

func ownedContentAttribute(t *testing.T, markup, id, name string) string {
	t.Helper()
	tag := regexp.MustCompile(`<[^>]+\sid="` + regexp.QuoteMeta(id) + `"[^>]*>`).FindString(markup)
	match := regexp.MustCompile(`\s` + regexp.QuoteMeta(name) + `="([^"]*)"`).FindStringSubmatch(tag)
	if len(match) != 2 {
		t.Fatalf("missing %s on %s", name, id)
	}
	return html.UnescapeString(match[1])
}

func ownedContentRequest(t *testing.T, handler http.Handler, path string, envelope protocol.Envelope) *httptest.ResponseRecorder {
	t.Helper()
	data, err := json.Marshal(envelope)
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, path, bytes.NewReader(data))
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	return response
}

func TestNotificationRendererPreparesOwnedHTTPContentWithOriginLayout(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	factoryCalls, renderCalls := 0, 0
	ref, noticeKey := notification.NewRef("owned-notice-holder"), key.String("draft")
	renderer, err := notification.NewRenderer("/owned-notice", notification.HolderProps{Ref: ref}, notification.RendererConfig{Version: "v1", Render: func(ctx context.Context, info notification.RenderInfo) (notification.Args, error) {
		factoryCalls++
		layout, form := compact.Current(ctx), variantcontext.Current(ctx)
		if layout == nil || layout.Size != "small" || layout.Orientation != "horizontal" || form == nil || form.Owner != "source-form" || form.Variant != "filled" {
			t.Fatalf("Holder origin layout was not restored: compact=%+v form=%+v", layout, form)
		}
		var data struct {
			Note string `json:"note"`
		}
		if err := info.Data.Decode(&data); err != nil {
			return notification.Args{}, err
		}
		child := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			renderCalls++
			return input.New(input.Props{ID: "owned-notice-input", Bind: state.Bind(state.New("owned-note", data.Note))}).Render(ctx, w)
		})
		return notification.Args{Title: content.Text("Edit note"), Description: content.View(config.Provider(config.Props{ID: "owned-note-theme", Theme: &theme.Config{Token: theme.Token{"fontSize": 17}}}, child))}, nil
	}})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, renderer.Holder())
	if err != nil {
		t.Fatal(err)
	}
	if factoryCalls != 0 || renderCalls != 0 {
		t.Fatal("initial Holder SSR executed the dynamic factory")
	}
	holder, err := protocol.Decode[protocol.NotificationConfig]("NotificationConfig", []byte(ownedContentAttribute(t, ownedContentHTML(t, page.Body()), ref.ID(), "data-antgo-props")))
	if err != nil || holder.Renderer == nil || holder.Renderer.Binding.Schema == nil {
		t.Fatal("Holder did not publish a typed renderer binding", err)
	}
	configurationJSON := regexp.MustCompile(`(?s)<script[^>]*\sid="antgo-config"[^>]*>(.*?)</script>`).FindStringSubmatch(ownedContentHTML(t, page.Scripts()))
	if len(configurationJSON) != 2 {
		t.Fatal("missing initial page configuration")
	}
	pageConfig, err := protocol.Decode[protocol.PageConfig]("PageConfig", []byte(configurationJSON[1]))
	if err != nil {
		t.Fatal(err)
	}
	action, err := renderer.Open(noticeKey, map[string]string{"note": "HTTP prepared"}).JSON(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	command, err := protocol.Decode[protocol.Command]("Command", action)
	if err != nil {
		t.Fatal(err)
	}
	run := func(mutate func(*protocol.LayoutContext)) *httptest.ResponseRecorder {
		display := rootThemeContext(map[string]int{})
		display.OriginLayout = &protocol.LayoutContext{Compact: &protocol.CompactContext{Size: "small", Orientation: "horizontal", First: true, Last: true}, FormVariant: &protocol.FormVariantContext{Owner: "source-form", Variant: "filled"}}
		if mutate != nil {
			mutate(display.OriginLayout)
		}
		return ownedContentRequest(t, app.EventHandler(renderer), renderer.Path(), protocol.Envelope{Protocol: protocol.Version, Build: pageConfig.Build, Scope: pageConfig.Scope, Request: "owned-request", Instance: ref.ID(), Event: "notification.render", Schema: *holder.Renderer.Binding.Schema, Sequence: 1, Regions: map[string]int{}, Data: command.Data, Context: display})
	}
	for name, mutate := range map[string]func(*protocol.LayoutContext){
		"compact size": func(frame *protocol.LayoutContext) { frame.Compact.Size = "invalid" },
		"Form owner":   func(frame *protocol.LayoutContext) { frame.FormVariant.Owner = "" },
		"Form variant": func(frame *protocol.LayoutContext) { frame.FormVariant.Variant = "invalid" },
	} {
		t.Run(name, func(t *testing.T) {
			response := run(mutate)
			if response.Code != http.StatusBadRequest || factoryCalls != 0 || renderCalls != 0 {
				t.Fatalf("invalid origin reached business: code=%d factories=%d renders=%d body=%s", response.Code, factoryCalls, renderCalls, response.Body.String())
			}
		})
	}
	actual := run(nil)
	if actual.Code != http.StatusOK {
		t.Fatalf("%d %s", actual.Code, actual.Body.String())
	}
	response, err := protocol.Decode[protocol.Response]("Response", actual.Body.Bytes())
	if err != nil {
		t.Fatal(err)
	}
	if factoryCalls != 1 || renderCalls != 1 || len(response.Operations) != 1 || response.Operations[0].Type != "notification.open" || response.Operations[0].Target != ref.ID() {
		t.Fatalf("dynamic source did not execute exactly once: factories=%d renders=%d operations=%+v", factoryCalls, renderCalls, response.Operations)
	}
	opened, err := protocol.Decode[protocol.NotificationOpen]("NotificationOpen", response.Operations[0].Data)
	if err != nil || opened.Prepared == nil {
		t.Fatal("missing prepared notification content", err)
	}
	prepared := opened.Prepared
	if prepared.Owner != notification.ContentOwner(ref.ID(), noticeKey) || prepared.Source != noticeKey.Canonical() || len(response.Fragments) != 0 || response.Region != "" || response.Revision != 0 || strings.Contains(prepared.Html, "data-antgo-region=") || strings.Contains(prepared.Html, "data-antgo-revision=") {
		t.Fatal("owned content acquired a Region revision or lost its typed-key identity", prepared, response.Region, response.Revision)
	}
	if !strings.Contains(prepared.Html, "owned-notice-input") || !strings.Contains(prepared.Html, "ant-input-filled") || !strings.Contains(prepared.Html, `data-antgo-compact="horizontal"`) || len(prepared.Models) != 1 || prepared.Models[0].Name != "owned-note" || string(prepared.Models[0].Initial) != `"HTTP prepared"` {
		t.Fatal("prepared content lost its input, layout or model", prepared)
	}
	if len(prepared.Themes) != 1 || prepared.Themes[0].Definition.Owner != prepared.Owner || prepared.Themes[0].Definition.Parent != config.RootScope {
		t.Fatal("prepared theme was not owned by the notice", prepared.Themes)
	}
	foundInput := false
	for _, resource := range response.Resources {
		if resource.Build != pageConfig.Build {
			t.Fatal("prepared resource uses another build", resource)
		}
		if resource.Id == "input" && len(resource.Js) > 0 {
			foundInput = true
		}
	}
	if !foundInput {
		t.Fatal("HTTP prepared input did not publish its client resource", response.Resources)
	}
}

func TestNotificationStaticActionsCreateOneHolderInAppRootContext(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	root := config.Props{PrefixCls: "app", IconPrefixCls: "app-icon", Notification: &config.NotificationConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"title": "root-title"}}, CloseIcon: content.Text("Root close")}}
	local := config.Props{ID: "notice-trigger-provider", PrefixCls: "widget", IconPrefixCls: "widget-icon", Direction: config.RTL, Notification: &config.NotificationConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"title": "local-title"}}, CloseIcon: content.Text("Local close")}}
	body := config.Provider(local, space.Compact(space.CompactProps{Size: config.Small},
		button.New(button.Props{ID: "static-notice-one", OnClick: event.Do[button.Click](notification.Success(notification.Args{Title: content.Text("Saved")}))}),
		button.New(button.Props{ID: "static-notice-two", OnClick: event.Do[button.Click](notification.Error(notification.Args{Title: content.Text("Failed")}), notification.Destroy())}),
	))
	page, err := app.Prepare(t.Context(), antgo.PageProps{Config: root}, body)
	if err != nil {
		t.Fatal(err)
	}
	markup := ownedContentHTML(t, page.Body())
	if strings.Count(markup, `data-antgo-component="notification"`) != 1 {
		t.Fatal("static actions did not share exactly one root Holder")
	}
	holder, err := protocol.Decode[protocol.NotificationConfig]("NotificationConfig", []byte(ownedContentAttribute(t, markup, notification.StaticHolderID, "data-antgo-props")))
	if err != nil {
		t.Fatal(err)
	}
	if holder.RootPrefix != "app" || holder.IconPrefix != "app-icon" || holder.Rtl || holder.Semantics.ClassNames["title"] != "root-title" || holder.Defaults.CloseIcon == nil || holder.Defaults.CloseIcon.Text == nil || *holder.Defaults.CloseIcon.Text != "Root close" || ownedContentAttribute(t, markup, notification.StaticHolderID, "data-antgo-theme") != config.RootScope {
		t.Fatal("static Holder inherited its trigger's local Provider", holder)
	}
	layout, err := protocol.Decode[protocol.LayoutContext]("LayoutContext", []byte(ownedContentAttribute(t, markup, notification.StaticHolderID, "data-antgo-layout")))
	if err != nil || layout.Compact != nil || layout.FormVariant != nil {
		t.Fatal("static Holder inherited the trigger's layout", layout, err)
	}
	for _, id := range []string{"static-notice-one", "static-notice-two"} {
		buttonConfig, err := protocol.Decode[protocol.ButtonConfig]("ButtonConfig", []byte(ownedContentAttribute(t, markup, id, "data-antgo-props")))
		if err != nil || buttonConfig.OnClick == nil {
			t.Fatal("missing static action binding", id, err)
		}
		for _, command := range buttonConfig.OnClick.Commands {
			if command.Target != notification.StaticHolderID {
				t.Fatal("static action targets a different Holder", command)
			}
		}
	}
}
