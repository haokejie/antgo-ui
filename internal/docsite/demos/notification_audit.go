package demos

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"

	"github.com/a-h/templ"
)

func notificationAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/notification/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func notificationAuditButton(id, label string, action event.Action) templ.Component {
	return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](action)}, antgo.Text(label))
}

// NotificationAudit covers actual keyed holders, running timers and mounted Go content.
func NotificationAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"queue", "timer", "content", "renderer", "migration"} {
		ref := notification.NewRef("notification-" + profile + "-holder")
		props := notification.HolderProps{Ref: ref, Key: key.String(ref.ID()), Duration: option.Some[any](false), Stack: false}
		provider := config.Props{ID: "notification-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "notification-audit"}}}
		closed, err := notificationAuditEndpoint[struct{}](mux, app, profile, "close")
		if err != nil {
			return nil, err
		}
		closable, err := notificationAuditEndpoint[struct{}](mux, app, profile, "closable-close")
		if err != nil {
			return nil, err
		}
		clicked, err := notificationAuditEndpoint[struct{}](mux, app, profile, "click")
		if err != nil {
			return nil, err
		}
		args := func(name string, placement notification.Placement) notification.Args {
			return notification.Args{Key: key.String(name), Title: content.Text(name), Description: content.Text("Body " + name), Placement: placement, Attrs: templ.Attributes{"data-audit-key": name}, OnClose: closed, OnClick: clicked, Closable: notification.ClosableConfig{OnClose: closable}}
		}
		children := []templ.Component{}
		switch profile {
		case "queue":
			props.MaxCount = option.Some(6.0)
			for _, placement := range []notification.Placement{notification.Top, notification.TopLeft, notification.TopRight, notification.Bottom, notification.BottomLeft, notification.BottomRight} {
				name := "place-" + string(placement)
				children = append(children, notificationAuditButton("notification-open-"+string(placement), "Open "+string(placement), ref.Open(args(name, placement))))
			}
			moved := args("place-topRight", notification.BottomLeft)
			moved.Title = content.Text("Moved topRight")
			children = append(children, notificationAuditButton("notification-move", "Move same key", ref.Open(moved)))
			updated := args("place-topRight", notification.TopRight)
			updated.Title = content.Text("Updated topRight")
			children = append(children, notificationAuditButton("notification-update", "Update same key", ref.Open(updated)), notificationAuditButton("notification-extra", "Exceed maxCount", ref.Open(args("extra", notification.BottomRight))), notificationAuditButton("notification-destroy", "Destroy all", ref.Destroy()), notification.NewHolder(props))
		case "timer":
			props.Duration, props.ShowProgress, props.Stack = option.Some[any](1.6), option.Some(true), notification.StackConfig{Threshold: option.Some(2.0)}
			for _, name := range []string{"timer-a", "timer-b", "timer-c"} {
				children = append(children, notificationAuditButton("notification-open-"+name, "Open "+name, ref.Open(args(name, notification.TopRight))))
			}
			updated := args("timer-c", notification.TopRight)
			updated.Title = content.Text("Updated timer-c")
			children = append(children, notificationAuditButton("notification-update", "Update same timer", ref.Open(updated)), notification.NewHolder(props))
		case "content":
			provider.Direction = config.RTL
			provider.Notification = &config.NotificationConfig{Config: semantic.Config{Class: "provider-notification", Style: semantic.Style{"letter-spacing": "0.2px"}, ClassNames: semantic.ClassNames{"root": "provider-root", "title": "provider-title", "list": "provider-list"}, Styles: semantic.Styles{"title": {"color": "rgb(90, 60, 130)"}, "listContent": {"outline-color": "rgb(30, 60, 90)"}}}, CloseIcon: content.Text("Dismiss")}
			provider.Theme.Components = map[string]theme.Component{"Notification": {Token: theme.Token{"width": 360, "colorSuccessBg": "#eff8f2"}}}
			action, err := notificationAuditEndpoint[button.Click](mux, app, profile, "action")
			if err != nil {
				return nil, err
			}
			notice := args("draft", notification.TopRight)
			notice.Type = notification.SuccessType
			notice.Title = content.Text("Draft notice")
			notice.Description = content.View(input.New(input.Props{ID: "notification-draft-input", Key: key.String("notification-draft-input"), DefaultValue: option.Some("Draft seed"), Style: semantic.Style{"width": "160px"}, Attrs: templ.Attributes{"aria-label": "Notification draft"}}))
			notice.Actions = content.View(button.New(button.Props{ID: "notification-draft-action", OnClick: action}, antgo.Text("Record action")))
			notice.Class, notice.ClassNames = "caller-notification", semantic.ClassNames{"root": "local-root", "description": "local-description", "close": "local-close"}
			notice.Styles = semantic.Styles{"root": {"border-radius": "10px"}, "description": {"margin-top": "3px"}, "close": {"color": "rgb(150, 60, 70)"}}
			props.Sources = []notification.Args{notice}
			props.ClassNames = semantic.ClassNames{"listContent": "holder-content", "title": "holder-title"}
			holder := func(updated bool) templ.Component {
				text := "0"
				if updated {
					text = "1"
				}
				return antgo.Group(element.New("span", element.Props{ID: "notification-content-revision"}, antgo.Text(text)), notification.NewHolder(props))
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/notification/content/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("notification-content-region", holder(true))}}, nil
			}, event.WithRegions("notification-content-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/notification/content/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("notification-content-region", element.New("div", element.Props{ID: "notification-content-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("notification-content-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, notificationAuditButton("notification-open-draft", "Open Go content", ref.OpenSource(key.String("draft"))), button.New(button.Props{ID: "notification-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Holder Region")), button.New(button.Props{ID: "notification-remove", OnClick: remove.Binding()}, antgo.Text("Remove Holder Region")), antgo.Region("notification-content-region", holder(false)))
		case "migration":
			body, err := feedbackMigrationAudit(mux, app, props)
			if err != nil {
				return nil, err
			}
			children = append(children, body)
		case "renderer":
			renderer, err := notification.NewRenderer("/events/notification/renderer/render", props, notification.RendererConfig{Version: "notification-audit@1", Render: func(_ context.Context, info notification.RenderInfo) (notification.Args, error) {
				var version string
				if err := info.Data.Decode(&version); err != nil {
					return notification.Args{}, err
				}
				color := "#1677ff"
				if version == "second" {
					color = "#531dab"
				}
				p := args("server", notification.TopRight)
				if version == "moved" {
					p.Placement = notification.BottomLeft
				}
				p.Title = content.Text("Dynamic Go content")
				p.Description = content.View(config.Provider(config.Props{ID: "notification-renderer-inner", Theme: &theme.Config{Token: theme.Token{"colorPrimary": color}, CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "notification-renderer-inner-vars"}}}, element.HTML("strong")(templ.Attributes{"id": "notification-renderer-version"}, antgo.Text("Server "+version)), input.New(input.Props{ID: "notification-renderer-input", Key: key.String("notification-renderer-input"), Bind: state.Bind(state.New("notification-renderer-value", "Bound seed")), Style: semantic.Style{"width": "160px"}, Attrs: templ.Attributes{"aria-label": "Renderer draft"}})))
				return p, nil
			}})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			children = append(children, notificationAuditButton("notification-render-first", "Render first", renderer.Open(key.String("server"), "first")), notificationAuditButton("notification-render-second", "Render same key", renderer.Open(key.String("server"), "second")), notificationAuditButton("notification-render-move", "Move renderer", renderer.Open(key.String("server"), "moved")), notificationAuditButton("notification-destroy", "Destroy rendered content", ref.Destroy()), renderer.Holder())
		}
		scenes = append(scenes, Scenario{ID: "notification-" + profile + "-demo", Title: profile, Description: "Native Notification " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "notification-audit-host", Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "align-items": "flex-start", "gap": "16px", "width": "640px", "max-width": "100%"}}, children...))})
	}
	return scenes, nil
}

// Each query reads the current Holder context, so stale HTML cannot stand in
// for a fresh render after the Provider changes.
func feedbackMigrationAudit(mux *http.ServeMux, server *antgo.App, props notification.HolderProps) (templ.Component, error) {
	const region = "feedback-migration"
	field := func(ctx context.Context, id, text string) (content.Node, error) {
		cfg, err := config.CurrentConfig(ctx)
		if err != nil {
			return content.Node{}, err
		}
		return content.View(antgo.Group(element.HTML("strong")(templ.Attributes{"id": id + "-scope"}, antgo.Text(cfg.CSSVar.Key+" "+text)), input.New(input.Props{ID: id + "-draft", DefaultValue: option.Some("seed"), Style: semantic.Style{"width": "112px"}}))), nil
	}
	notices, err := notification.NewRenderer("/events/notification/migration/notice", props, notification.RendererConfig{Version: "notice-v1", Render: func(ctx context.Context, info notification.RenderInfo) (notification.Args, error) {
		var text string
		if err := info.Data.Decode(&text); err != nil {
			return notification.Args{}, err
		}
		body, err := field(ctx, "notice", text)
		return notification.Args{Title: content.Text("Details"), Description: body, Placement: notification.BottomLeft}, err
	}})
	if err != nil {
		return nil, err
	}
	ref := message.NewRef("message-migration-holder")
	messages, err := message.NewRenderer("/events/notification/migration/message", message.HolderProps{Ref: ref, Key: key.String(ref.ID()), Duration: option.Some[any](false)}, message.RendererConfig{Version: "message-v1", Render: func(ctx context.Context, info message.RenderInfo) (message.Args, error) {
		var text string
		if err := info.Data.Decode(&text); err != nil {
			return message.Args{}, err
		}
		body, err := field(ctx, "message", text)
		return message.Args{Content: body}, err
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(notices.Path(), server.EventHandler(notices))
	mux.Handle(messages.Path(), server.EventHandler(messages))
	holders := func(id string) templ.Component {
		return config.Provider(config.Props{ID: id, Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: id + "-vars"}}}, messages.Holder(), notices.Holder())
	}
	move, err := event.NewEndpoint[button.Click]("/actions/notification/migration/move", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(region, holders("second"))}}, nil
	}, event.WithRegions(region))
	if err != nil {
		return nil, err
	}
	mux.Handle(move.Path(), server.EventHandler(move))
	return antgo.Group(
		notificationAuditButton("migration-notice", "Open notice", notices.Open(key.Int(1), "N1")),
		notificationAuditButton("migration-message", "Open message", messages.Open(key.String("1"), "M1")),
		notificationAuditButton("migration-update", "Update notice", notices.Open(key.Int(1), "N2")),
		button.New(button.Props{ID: "migration-move", OnClick: move.Binding()}, antgo.Text("Change Provider")),
		antgo.Region(region, holders("first"))), nil
}
