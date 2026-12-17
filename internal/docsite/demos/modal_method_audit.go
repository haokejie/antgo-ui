package demos

import (
	"context"
	"errors"
	"net/http"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/modal"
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

func modalMethodAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/modal-method/"+profile+"/"+name, func(context.Context, T) (event.Result, error) {
		if name == "reject" {
			return event.Result{}, errors.New("modal method audit: rejected")
		}
		return event.Result{}, nil
	})
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func ModalMethodAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"basic", "lifecycle", "http", "content"} {
		ref := modal.NewRef("modal-method-" + profile + "-holder")
		provider := config.Props{ID: "modal-method-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "modal-method-audit"}}}
		ok, err := modalMethodAuditEndpoint[modal.MethodAction](mux, app, profile, "ok")
		if err != nil {
			return nil, err
		}
		cancel, err := modalMethodAuditEndpoint[modal.MethodAction](mux, app, profile, "cancel")
		if err != nil {
			return nil, err
		}
		after, err := modalMethodAuditEndpoint[modal.MethodClose](mux, app, profile, "after-close")
		if err != nil {
			return nil, err
		}
		props := func(name, title, text string, kind modal.MethodType) modal.MethodProps {
			p := modalMethodProps(name, title, text)
			p.Type, p.OnOk, p.OnCancel, p.AfterClose = kind, ok, cancel, after
			return p
		}
		children := []templ.Component{modalMethodButton("modal-method-outside", "Outside dialog")}
		switch profile {
		case "basic":
			click, err := modalMethodAuditEndpoint[button.Click](mux, app, profile, "button-click")
			if err != nil {
				return nil, err
			}
			sources := []modal.MethodProps{}
			for _, kind := range []modal.MethodType{modal.InfoType, modal.SuccessType, modal.ErrorType, modal.WarningType, modal.ConfirmType} {
				p := props("method-basic-"+string(kind), "Method "+string(kind), "Native method content", kind)
				p.Props.OkButtonProps.OnClick = click
				sources = append(sources, p)
				children = append(children, modalMethodButton("modal-method-open-"+string(kind), "Open "+string(kind), ref.OpenSource(p.Key)))
			}
			children = append(children, modal.NewHolder(modal.HolderProps{Ref: ref, Sources: sources}))
		case "lifecycle":
			a := props("method-alpha", "Alpha", "", modal.InfoType)
			a.Content = content.View(modalMethodColumn(antgo.Text("First dialog"), modalMethodButton("modal-method-destroy-all", "Destroy all", ref.Destroy())))
			updated := props("method-beta", "Updated beta", "", modal.SuccessType)
			updated.Props.OkButtonProps.ID, updated.Props.CancelButtonProps.ID = "method-beta-updated-ok", "method-beta-updated-cancel"
			updated.Content = content.View(modalMethodColumn(antgo.Text("Updated second dialog"), modalMethodButton("modal-method-destroy-one", "Destroy beta", ref.Destroy(updated.Key))))
			b := props("method-beta", "Beta", "", modal.ConfirmType)
			b.Content = content.View(modalMethodColumn(antgo.Text("Second dialog"), modalMethodButton("modal-method-update", "Update beta", ref.Update(b.Key, updated))))
			children = append(children, modalMethodButton("modal-method-open-many", "Open two", ref.OpenSource(a.Key), ref.OpenSource(b.Key)), modal.NewHolder(modal.HolderProps{Ref: ref, Sources: []modal.MethodProps{a, b}}))
		case "http":
			rejected, err := modalMethodAuditEndpoint[modal.MethodAction](mux, app, profile, "reject")
			if err != nil {
				return nil, err
			}
			good := props("method-http-ok", "Submit changes", "Real HTTP success closes this dialog.", modal.ConfirmType)
			bad := props("method-http-reject", "Continue after rejection", "", modal.ConfirmType)
			bad.OnOk = rejected
			bad.Content = content.View(modalMethodDraft(modal.MethodContentOwner(ref.ID(), bad.Key), "HTTP method draft", "HTTP draft seed", "Editable request", false))
			children = append(children, modalMethodButton("modal-method-open-ok", "Open successful request", ref.OpenSource(good.Key)), modalMethodButton("modal-method-open-reject", "Open rejected request", ref.OpenSource(bad.Key)), modal.NewHolder(modal.HolderProps{Ref: ref, Sources: []modal.MethodProps{good, bad}}))
		case "content":
			provider.Direction = config.RTL
			provider.Modal = &config.ModalConfig{Config: semantic.Config{Class: "method-provider", ClassNames: semantic.ClassNames{"body": "method-provider-body", "title": "method-provider-title"}, Styles: semantic.Styles{"body": {"letter-spacing": "0.2px"}}}}
			provider.Theme.Components = map[string]theme.Component{"Modal": {Token: theme.Token{"contentBg": "#f3f8ff", "titleColor": "#0958d9"}}}
			var body func(string) templ.Component
			refresh, err := event.NewEndpoint[button.Click]("/actions/modal-method/content/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("modal-method-content-region", body("1"))}}, nil
			}, event.WithRegions("modal-method-content-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			remove, err := event.NewEndpoint[button.Click]("/actions/modal-method/content/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("modal-method-content-region", element.New("span", element.Props{ID: "modal-method-content-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("modal-method-content-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(remove.Path(), app.EventHandler(remove))
			decorate := func(p modal.MethodProps) modal.MethodProps {
				p.Props.PrefixCls, p.Props.Width, p.Props.Centered = "sample-modal", 440, option.Some(true)
				p.Props.ClassNames, p.Props.Styles = semantic.ClassNames{"body": "method-local-body"}, semantic.Styles{"body": {"color": "#0958d9"}}
				return p
			}
			draft := decorate(props("method-draft", "Go draft", "", modal.ConfirmType))
			draft.Content = content.View(modalMethodDraft(modal.MethodContentOwner(ref.ID(), draft.Key), "Method Go draft", "Draft seed", "Finite Go content", false,
				modalMethodButton("modal-method-repeat", "Repeat same source", ref.OpenSource(draft.Key)),
				button.New(button.Props{ID: "modal-method-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Region")),
				button.New(button.Props{ID: "modal-method-remove", OnClick: remove.Binding()}, antgo.Text("Remove Holder"))))
			var renderer *modal.MethodRenderer
			renderer, err = modal.NewMethodRenderer("/queries/modal-method/content/render", modal.HolderProps{Ref: ref, Sources: []modal.MethodProps{draft}}, modal.MethodRendererConfig{Version: "modal-method-audit-v1", Render: func(_ context.Context, info modal.MethodRenderInfo) (modal.MethodProps, error) {
				var version string
				if err := info.Data.Decode(&version); err != nil {
					return modal.MethodProps{}, err
				}
				p := decorate(props("method-server", "Server "+version, "", modal.ConfirmType))
				p.Content = content.View(modalMethodDraft(modal.MethodContentOwner(ref.ID(), info.Key), "Method Renderer draft", "Bound seed", "Server "+version, true, modalMethodButton("modal-method-render-second", "Render second", renderer.Open(key.String("method-server"), "second")), button.New(button.Props{ID: "modal-method-remove", OnClick: remove.Binding()}, antgo.Text("Remove Holder"))))
				return p, nil
			}})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			body = func(revision string) templ.Component {
				return modalMethodColumn(element.New("span", element.Props{ID: "modal-method-content-revision"}, antgo.Text(revision)), renderer.Holder())
			}
			children = append(children, modalMethodButton("modal-method-open-draft", "Open Go draft", ref.OpenSource(draft.Key)), modalMethodButton("modal-method-render-first", "Render first", renderer.Open(key.String("method-server"), "first")), antgo.Region("modal-method-content-region", body("0")))
		}
		scenes = append(scenes, Scenario{ID: "modal-method-" + profile + "-demo", Title: profile, Description: "Native Modal method " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "modal-method-audit-host", Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "16px", "width": "720px", "max-width": "100%"}}, children...))})
	}
	return scenes, nil
}
