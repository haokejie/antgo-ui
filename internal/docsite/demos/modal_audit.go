package demos

import (
	"context"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/drawer"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/tour"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

func modalAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string, commands ...event.Command) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/modal/"+profile+"/"+name, func(context.Context, T) (event.Result, error) {
		return event.Result{Commands: commands}, nil
	})
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func modalAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string, opened state.Ref[bool]) (modal.Props, error) {
	closed := event.Send(state.Set(opened, false))
	ok, err := modalAuditEndpoint[event.DOMEvent](mux, app, profile, id+"/ok", closed)
	if err != nil {
		return modal.Props{}, err
	}
	cancel, err := modalAuditEndpoint[event.DOMEvent](mux, app, profile, id+"/cancel", closed)
	if err != nil {
		return modal.Props{}, err
	}
	userCancel, err := modalAuditEndpoint[button.Click](mux, app, profile, id+"/cancel-user")
	if err != nil {
		return modal.Props{}, err
	}
	onClose, err := modalAuditEndpoint[struct{}](mux, app, profile, id+"/closable-close")
	if err != nil {
		return modal.Props{}, err
	}
	closeAfter, err := modalAuditEndpoint[struct{}](mux, app, profile, id+"/closable-after")
	if err != nil {
		return modal.Props{}, err
	}
	after, err := modalAuditEndpoint[bool](mux, app, profile, id+"/after")
	if err != nil {
		return modal.Props{}, err
	}
	afterClose, err := modalAuditEndpoint[struct{}](mux, app, profile, id+"/closed")
	if err != nil {
		return modal.Props{}, err
	}
	return modal.Props{ID: id, Key: key.String(id), Bind: state.Bind(opened), RootClass: id + "-owner", Title: content.Text(id), Attrs: templ.Attributes{"data-audit-modal": id}, OnOk: ok, OnCancel: cancel, AfterClose: afterClose, AfterOpenChange: after, Closable: modal.ClosableConfig{OnClose: onClose, AfterClose: closeAfter}, OkButtonProps: &button.Props{ID: id + "-ok"}, CancelButtonProps: &button.Props{ID: id + "-cancel", OnClick: userCancel}}, nil
}

func modalAuditTrigger(id string, opened state.Ref[bool]) templ.Component {
	return button.New(button.Props{ID: id + "-trigger", OnClick: event.Do[button.Click](state.Set(opened, true))}, antgo.Text("Open "+id))
}

func modalAuditInput(id, initial string) templ.Component {
	return input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some(initial), Style: semantic.Style{"width": "160px"}, Attrs: templ.Attributes{"aria-label": id}})
}

// ModalAudit 的打开状态仅由业务命令更新，普通 Modal 不隐式关闭 Bind。
func ModalAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	result := []Scenario{}
	for _, profile := range []string{"basic", "semantic", "lifecycle", "responsive", "portals"} {
		var body templ.Component
		provider := config.Props{ID: "modal-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "modal-audit"}}}
		switch profile {
		case "basic":
			opened, busy, immediate := state.New("modal-basic-open", false), state.New("modal-busy-open", false), state.New("modal-immediate-open", false)
			p, err := modalAuditProps(mux, app, profile, "modal-basic", opened)
			if err != nil {
				return nil, err
			}
			p.DestroyOnHidden, p.TransitionName, p.MaskTransitionName = option.Some(true), option.Some(""), option.Some("")
			q, err := modalAuditProps(mux, app, profile, "modal-busy", busy)
			if err != nil {
				return nil, err
			}
			q.ConfirmLoading, q.TransitionName, q.MaskTransitionName = true, option.Some(""), option.Some("")
			userImmediate, err := modalAuditEndpoint[button.Click](mux, app, profile, "immediateUser")
			if err != nil {
				return nil, err
			}
			r := modal.Props{ID: "modal-immediate", RootClass: "modal-immediate-owner", Attrs: templ.Attributes{"data-audit-modal": "modal-immediate"}, Key: key.String("modal-immediate"), Bind: state.Bind(immediate), Title: content.Text("modal-immediate"), DestroyOnHidden: option.Some(true), TransitionName: option.Some(""), MaskTransitionName: option.Some(""), OnCancel: event.Do[event.DOMEvent](state.Set(immediate, false)), CancelButtonProps: &button.Props{ID: "modal-immediate-cancel", OnClick: userImmediate}}
			body = antgo.Group(modalAuditTrigger("modal-immediate", immediate), modal.New(r, antgo.Text("Synchronous local close retains the user callback.")), modalAuditTrigger("modal-basic", opened), modalAuditTrigger("modal-busy", busy), button.New(button.Props{ID: "modal-busy-close", OnClick: event.Do[button.Click](state.Set(busy, false))}, antgo.Text("Close busy externally")), modal.New(p, modalAuditInput("modal-basic-input", "basic draft")), modal.New(q, antgo.Text("The caller controls confirmLoading.")))
		case "semantic":
			opened := state.New("modal-semantic-open", false)
			p, err := modalAuditProps(mux, app, profile, "modal-semantic", opened)
			if err != nil {
				return nil, err
			}
			userOK, err := modalAuditEndpoint[button.Click](mux, app, profile, "modal-semantic/ok-user")
			if err != nil {
				return nil, err
			}
			p.OkButtonProps.OnClick, p.Centered, p.Width = userOK, option.Some(true), 460
			p.Style = semantic.Style{"letter-spacing": "0.3px"}
			p.Mask = modal.MaskConfig{Blur: option.Some(true)}
			p.ClassNames = semantic.ClassNames{}
			for _, part := range []string{"root", "header", "body", "footer", "container", "title", "wrapper", "mask", "close"} {
				p.ClassNames[part] = "modal-local-" + part
			}
			p.Styles = semantic.Styles{"header": {"padding-bottom": "6px"}, "title": {"color": "rgb(90, 60, 130)"}, "body": {"padding": "14px"}, "footer": {"margin-top": "18px"}, "close": {"color": "rgb(150, 60, 70)"}}
			p.ModalRender = func(info modal.RenderInfo) content.Node {
				return content.View(element.New("div", element.Props{ID: "modal-semantic-frame", Class: "modal-frame"}, info.Origin.Component()))
			}
			p.FooterRender = func(info modal.FooterRenderInfo) content.Node {
				return content.View(antgo.Group(info.CancelBtn(), element.New("span", element.Props{ID: "modal-semantic-note", Style: semantic.Style{"margin-inline": "12px"}}, antgo.Text("Review")), info.OkBtn()))
			}
			provider.Direction = config.RTL
			provider.Modal = &config.ModalConfig{Config: semantic.Config{Class: "modal-provider", Style: semantic.Style{"letter-spacing": "0.1px"}, ClassNames: semantic.ClassNames{"body": "modal-provider-body"}, Styles: semantic.Styles{"body": {"padding": "18px"}}}}
			body = antgo.Group(modalAuditTrigger("modal-semantic", opened), modal.New(p, antgo.Text("Provider and local semantics")))
		case "lifecycle":
			keep, destroy, loading := state.New("modal-kept-open", false), state.New("modal-destroyed-open", false), state.New("modal-loading-open", false)
			p, err := modalAuditProps(mux, app, profile, "modal-kept", keep)
			if err != nil {
				return nil, err
			}
			q, err := modalAuditProps(mux, app, profile, "modal-destroyed", destroy)
			if err != nil {
				return nil, err
			}
			r, err := modalAuditProps(mux, app, profile, "modal-loading", loading)
			if err != nil {
				return nil, err
			}
			p.ForceRender, q.DestroyOnHidden, r.ForceRender, r.Loading = true, option.Some(true), true, true
			refresh, err := event.NewEndpoint[button.Click]("/actions/modal/lifecycle/refresh", func(context.Context, button.Click) (event.Result, error) {
				updated := p
				updated.Title = content.Text("Updated kept draft")
				return event.Result{Fragments: []event.Fragment{event.Replace("modal-kept-region", modal.New(updated, modalAuditInput("modal-kept-input", "kept draft")))}}, nil
			}, event.WithRegions("modal-kept-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			p.FooterRender = func(info modal.FooterRenderInfo) content.Node {
				return content.View(antgo.Group(info.Origin.Component(), button.New(button.Props{ID: "modal-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh"))))
			}
			loaded, err := event.NewEndpoint[button.Click]("/actions/modal/lifecycle/loaded", func(context.Context, button.Click) (event.Result, error) {
				updated := r
				updated.Loading = false
				return event.Result{Fragments: []event.Fragment{event.Replace("modal-loading-region", modal.New(updated, modalAuditInput("modal-loaded-input", "loaded draft")))}}, nil
			}, event.WithRegions("modal-loading-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(loaded.Path(), app.EventHandler(loaded))
			body = antgo.Group(modalAuditTrigger("modal-kept", keep), modalAuditTrigger("modal-destroyed", destroy), modalAuditTrigger("modal-loading", loading), button.New(button.Props{ID: "modal-loaded", OnClick: loaded.Binding()}, antgo.Text("Loaded")), antgo.Region("modal-kept-region", modal.New(p, modalAuditInput("modal-kept-input", "kept draft"))), modal.New(q, modalAuditInput("modal-destroyed-input", "destroy draft")), antgo.Region("modal-loading-region", modal.New(r, modalAuditInput("modal-hidden-input", "must not render"))))
		case "portals":
			showModal := state.New("lazy-modal-open", false)
			showDrawer := state.New("lazy-drawer-open", false)
			showTour := state.New("lazy-tour-open", false)
			panels := func() templ.Component {
				dialog := modal.New(modal.Props{ID: "lazy-modal", Key: key.String("dialog"), Title: content.Text("Dialog"), Bind: state.Bind(showModal), OnCancel: event.Do[event.DOMEvent](state.Set(showModal, false))}, modalAuditInput("lazy-modal-draft", "Initial"))
				side := drawer.New(drawer.Props{ID: "lazy-drawer", Key: key.String("side"), Title: content.Text("Side"), Bind: state.Bind(showDrawer), OnClose: event.Do[event.DOMEvent](state.Set(showDrawer, false))}, modalAuditInput("lazy-drawer-draft", "Initial"))
				guide := tour.New(tour.Props{ID: "lazy-tour", Key: key.String("guide"), Mask: false, BindOpen: state.Bind(showTour), Steps: []tour.Step{
					{Title: content.Text("First")},
					{Title: content.Text("Second"), Description: content.View(modalAuditInput("lazy-tour-draft", "Initial"))},
				}})
				return antgo.Group(dialog, side, guide)
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/modal/portals/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("lazy-panels", panels())}}, nil
			}, event.WithRegions("lazy-panels"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			body = antgo.Group(modalAuditTrigger("lazy-modal", showModal), modalAuditTrigger("lazy-drawer", showDrawer), modalAuditTrigger("lazy-tour", showTour), button.New(button.Props{ID: "portal-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")), antgo.Region("lazy-panels", panels()))
		case "responsive":
			opened := state.New("modal-responsive-open", false)
			p, err := modalAuditProps(mux, app, profile, "modal-responsive", opened)
			if err != nil {
				return nil, err
			}
			p.Width, p.Centered = map[string]any{"xs": "calc(100vw - 32px)", "sm": 460, "lg": 620}, option.Some(true)
			p.Footer, p.Closable = content.Null(), false
			p.Mask = modal.MaskConfig{Closable: option.Some(false)}
			body = antgo.Group(modalAuditTrigger("modal-responsive", opened), modal.New(p, modalAuditInput("modal-responsive-input", "responsive draft")))
		}
		result = append(result, Scenario{ID: "modal-" + profile + "-demo", Title: profile, Description: "Modal native callbacks, portal, content and focus", Content: config.Provider(provider, element.New("div", element.Props{ID: "modal-audit-host", Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "align-items": "flex-start", "gap": "16px", "width": "640px", "max-width": "100%"}}, body)), Wide: true})
	}
	return result, nil
}
