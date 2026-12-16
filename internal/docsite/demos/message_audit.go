package demos

import (
	"context"
	"net/http"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"

	"github.com/a-h/templ"
)

func messageAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/message/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

// MessageAudit keeps actual public notices, timers and explicit server boundaries.
func MessageAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"basic", "queue", "timer", "content"} {
		ref := message.NewRef("message-" + profile + "-holder")
		props := message.HolderProps{Ref: ref, Key: key.String(ref.ID()), Duration: option.Some[any](false), Stack: false}
		provider := config.Props{ID: "message-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "message-audit"}}}
		closed, err := messageAuditEndpoint[message.Close](mux, app, profile, "close")
		if err != nil {
			return nil, err
		}
		clicked, err := messageAuditEndpoint[message.Click](mux, app, profile, "click")
		if err != nil {
			return nil, err
		}
		args := func(name, text string, kind message.Type) message.Args {
			return message.Args{Key: key.String(name), Content: content.Text(text), Type: kind, Attrs: templ.Attributes{"data-audit-key": name}, OnClick: clicked, OnClose: closed}
		}
		children := []templ.Component{button.New(button.Props{ID: "message-outside"}, antgo.Text("Outside message"))}
		switch profile {
		case "basic":
			provider.Message = &config.MessageConfig{Class: "message-provider", Style: semantic.Style{"letter-spacing": "0.2px"}, ClassNames: semantic.ClassNames{"list": "provider-list", "listContent": "provider-content", "root": "provider-root", "wrapper": "provider-wrapper", "icon": "provider-icon", "title": "provider-title"}, Styles: semantic.Styles{"title": {"color": "rgb(60, 80, 100)"}}}
			props.ClassNames = semantic.ClassNames{"listContent": "holder-content", "title": "holder-title"}
			for _, item := range []struct {
				name string
				kind message.Type
			}{{"info", message.InfoType}, {"success", message.SuccessType}, {"warning", message.WarningType}, {"error", message.ErrorType}, {"loading", message.LoadingType}, {"plain", ""}} {
				p := args("basic-"+item.name, "Message "+item.name, item.kind)
				p.ClassNames, p.Styles = semantic.ClassNames{"root": "local-root", "title": "local-title"}, semantic.Styles{"root": {"border-radius": "10px"}, "title": {"font-weight": "500"}}
				children = append(children, messageDemoButton("message-open-"+item.name, "Open "+item.name, ref.Open(p)))
			}
			children = append(children, messageDemoButton("message-destroy", "Destroy all", ref.Destroy()), message.NewHolder(props))
		case "queue":
			props.MaxCount, props.Stack = option.Some(3.0), message.StackConfig{Threshold: option.Some(2.0)}
			commands := []event.Action{}
			for _, name := range []string{"queue-a", "queue-b", "queue-c", "queue-d"} {
				p := args(name, "Message "+name, message.InfoType)
				commands = append(commands, ref.Open(p))
				children = append(children, messageDemoButton("message-open-"+name, "Open "+name, ref.Open(p)))
			}
			children = append(children,
				messageDemoButton("message-open-four", "Open four", commands...),
				messageDemoButton("message-update", "Update same key", ref.Success(args("queue-c", "Updated queue-c", message.SuccessType))),
				messageDemoButton("message-destroy-one", "Destroy queue-b", ref.Destroy(key.String("queue-b"))),
				messageDemoButton("message-destroy", "Destroy all", ref.Destroy()), message.NewHolder(props))
		case "timer":
			props.Duration, props.Top = option.Some[any](1.6), 88
			p := args("timed", "Timed message", message.InfoType)
			updated := args("timed", "Updated timed", message.SuccessType)
			noPause := args("no-pause", "No pause message", message.WarningType)
			noPause.PauseOnHover = option.Some(false)
			persistent := args("persistent", "Persistent message", message.InfoType)
			persistent.Duration = option.Null[any]()
			children = append(children,
				messageDemoButton("message-open-timed", "Open timed", ref.Open(p)),
				messageDemoButton("message-update", "Update timer", ref.Open(updated)),
				messageDemoButton("message-open-no-pause", "Open no pause", ref.Open(noPause)),
				messageDemoButton("message-open-persistent", "Open persistent", ref.Open(persistent)),
				messageDemoButton("message-destroy", "Destroy all", ref.Destroy()), message.NewHolder(props))
		case "content":
			provider.Direction = config.RTL
			provider.Message = &config.MessageConfig{Class: "provider-message", Style: semantic.Style{"letter-spacing": "0.2px"}, ClassNames: semantic.ClassNames{"list": "provider-list", "root": "provider-root", "wrapper": "provider-wrapper", "icon": "provider-icon", "title": "provider-title"}, Styles: semantic.Styles{"root": {"border": "1px solid #91caff"}, "title": {"color": "rgb(90, 60, 130)"}}}
			provider.Theme.Components = map[string]theme.Component{"Message": {Token: theme.Token{"contentBg": "#eef6ff", "contentPadding": "10px 14px"}}}
			props.PrefixCls, props.Top, props.GetContainer = "sample-message", 12, "#message-audit-container"
			props.ClassNames, props.Styles = semantic.ClassNames{"listContent": "holder-content", "title": "holder-title"}, semantic.Styles{"root": {"border-radius": "10px"}}
			inputChanged, err := messageAuditEndpoint[input.Change](mux, app, profile, "input")
			if err != nil {
				return nil, err
			}
			draft := args("draft", "", message.InfoType)
			draft.Content = content.View(messageDraft("Message draft", "Draft seed", "Draft notice", false, inputChanged))
			props.Sources = []message.Args{draft}
			renderer, err := message.NewRenderer("/queries/message/content/render", props, message.RendererConfig{Version: "message-audit-v1", Render: func(_ context.Context, info message.RenderInfo) (message.Args, error) {
				var version string
				if err := info.Data.Decode(&version); err != nil {
					return message.Args{}, err
				}
				kind := message.SuccessType
				if version == "first" {
					kind = message.LoadingType
				}
				p := args("server", "", kind)
				p.Content = content.View(messageDraft("Renderer draft", "Bound seed", "Server "+version, true, inputChanged))
				return p, nil
			}})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			body := func(revision string) templ.Component {
				return antgo.Group(element.New("span", element.Props{ID: "message-content-revision"}, antgo.Text(revision)), renderer.Holder())
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/message/content/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("message-content-region", body("1"))}}, nil
			}, event.WithRegions("message-content-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/message/content/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("message-content-region", element.New("span", element.Props{ID: "message-content-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("message-content-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children,
				messageDemoButton("message-open-draft", "Open Go draft", ref.OpenSource(key.String("draft"))),
				messageDemoButton("message-repeat-draft", "Update same Go source", ref.OpenSource(key.String("draft"))),
				button.New(button.Props{ID: "message-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Holder Region")),
				messageDemoButton("message-render-first", "Render first", renderer.Open(key.String("server"), "first")),
				messageDemoButton("message-render-second", "Render second", renderer.Open(key.String("server"), "second")),
				messageDemoButton("message-destroy", "Destroy all", ref.Destroy()),
				button.New(button.Props{ID: "message-remove", OnClick: remove.Binding()}, antgo.Text("Remove Holder Region")),
				antgo.Region("message-content-region", body("0")),
				element.New("div", element.Props{ID: "message-audit-container", Style: semantic.Style{"position": "relative", "transform": "translateZ(0)", "overflow": "hidden", "width": "640px", "max-width": "100%", "height": "320px", "border": "1px solid #eeeeee"}}))
		}
		scenes = append(scenes, Scenario{ID: "message-" + profile + "-demo", Title: profile, Description: "Native Message " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "message-audit-host", Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "align-items": "flex-start", "gap": "16px", "width": "720px", "max-width": "100%"}}, children...))})
	}
	return scenes, nil
}
