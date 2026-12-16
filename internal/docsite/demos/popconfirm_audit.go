package demos

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"sync"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/popconfirm"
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

type popconfirmAuditEvents struct {
	open, after            event.Binding[bool]
	confirm, cancel, popup event.Binding[event.DOMEvent]
	ok, cancelButton       event.Binding[button.Click]
}

func popconfirmAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	e, err := event.NewEndpoint[T]("/events/popconfirm/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(e.Path(), app.EventHandler(e))
	return e.Binding(), nil
}

func popconfirmAuditBindings(mux *http.ServeMux, app *antgo.App, profile string) (popconfirmAuditEvents, error) {
	var e popconfirmAuditEvents
	var err error
	if e.open, err = popconfirmAuditEndpoint[bool](mux, app, profile, "open"); err != nil {
		return e, err
	}
	if e.after, err = popconfirmAuditEndpoint[bool](mux, app, profile, "after"); err != nil {
		return e, err
	}
	if profile != "async" {
		if e.confirm, err = popconfirmAuditEndpoint[event.DOMEvent](mux, app, profile, "confirm"); err != nil {
			return e, err
		}
	}
	if e.cancel, err = popconfirmAuditEndpoint[event.DOMEvent](mux, app, profile, "cancel"); err != nil {
		return e, err
	}
	if e.popup, err = popconfirmAuditEndpoint[event.DOMEvent](mux, app, profile, "popup"); err != nil {
		return e, err
	}
	if e.ok, err = popconfirmAuditEndpoint[button.Click](mux, app, profile, "override-ok"); err != nil {
		return e, err
	}
	if e.cancelButton, err = popconfirmAuditEndpoint[button.Click](mux, app, profile, "override-cancel"); err != nil {
		return e, err
	}
	return e, nil
}

func popconfirmAuditProps(id string, e popconfirmAuditEvents) popconfirm.Props {
	return popconfirm.Props{ID: id, Key: key.String(id), TriggerID: id + "-trigger", ContentID: id + "-content", Title: content.Text("Remove this item?"), Description: content.Text("This action cannot be undone."), OkText: content.Text("Confirm"), CancelText: content.Text("Cancel"), Placement: popconfirm.BottomLeft, RenderTrigger: element.HTML("button"), TriggerAttrs: templ.Attributes{"type": "button", "data-audit-trigger": id}, TriggerClass: "popconfirm-audit-trigger", TriggerStyle: semantic.Style{"font": "inherit", "padding": "6px 12px", "border": "1px solid rgb(217, 217, 217)", "background": "rgb(255, 255, 255)"}, OnOpenChange: e.open, AfterOpenChange: e.after, OnConfirm: e.confirm, OnCancel: e.cancel, OnPopupClick: e.popup, OkButtonProps: &button.Props{ID: id + "-ok"}, CancelButtonProps: &button.Props{ID: id + "-cancel"}}
}

func popconfirmAuditModel(e popconfirmAuditEvents, model state.Ref[bool], enabled, refreshed bool) templ.Component {
	p := popconfirmAuditProps("popconfirm-bound", e)
	p.Bind, p.Disabled = state.Bind(model), option.Some(!enabled)
	p.RenderTitle = func() content.Node {
		text := "Bound confirmation"
		if refreshed {
			text = "Revised confirmation"
		}
		return content.Text(text)
	}
	p.Title = content.Node{}
	p.Description = content.View(input.New(input.Props{ID: "popconfirm-draft", Key: key.String("draft"), DefaultValue: option.Some("draft"), Style: semantic.Style{"width": "140px"}}))
	return popconfirm.New(p, antgo.Text("Bound trigger"))
}

type popconfirmAuditRun struct {
	release chan struct{}
	mode    string
}
type popconfirmAuditGate struct {
	sync.Mutex
	run                               *popconfirmAuditRun
	calls, active, finished, canceled int
}

func popconfirmAuditAsync(mux *http.ServeMux, app *antgo.App) (event.Binding[event.DOMEvent], error) {
	gate := &popconfirmAuditGate{}
	mux.HandleFunc("/audit/popconfirm/control", func(w http.ResponseWriter, r *http.Request) {
		gate.Lock()
		defer gate.Unlock()
		mode := r.URL.Query().Get("mode")
		if r.Method == http.MethodPost {
			switch mode {
			case "hold":
				if gate.active != 0 {
					http.Error(w, "confirmation still pending", 409)
					return
				}
				gate.run = &popconfirmAuditRun{release: make(chan struct{})}
			case "success", "failure":
				if gate.run == nil || gate.active == 0 || gate.run.mode != "" {
					http.Error(w, "no pending confirmation", 409)
					return
				}
				gate.run.mode = mode
				close(gate.run.release)
			default:
				http.Error(w, "invalid audit control", 400)
				return
			}
		} else if r.Method != http.MethodGet {
			http.Error(w, "method", 405)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]int{"calls": gate.calls, "active": gate.active, "finished": gate.finished, "canceled": gate.canceled})
	})
	e, err := event.NewEndpoint[event.DOMEvent]("/events/popconfirm/async/confirm", func(ctx context.Context, _ event.DOMEvent) (event.Result, error) {
		gate.Lock()
		run := gate.run
		if run == nil || run.mode != "" {
			gate.Unlock()
			return event.Result{}, fmt.Errorf("audit confirmation was not armed")
		}
		gate.calls++
		gate.active++
		gate.Unlock()
		select {
		case <-ctx.Done():
			gate.Lock()
			gate.active--
			gate.canceled++
			gate.Unlock()
			return event.Result{}, ctx.Err()
		case <-run.release:
			gate.Lock()
			gate.active--
			gate.finished++
			mode := run.mode
			gate.Unlock()
			if mode == "failure" {
				return event.Result{}, fmt.Errorf("popconfirm audit rejection")
			}
			return event.Result{}, nil
		}
	})
	if err != nil {
		return event.Binding[event.DOMEvent]{}, err
	}
	mux.Handle(e.Path(), app.EventHandler(e))
	return e.Binding(), nil
}

// PopconfirmAudit uses actual HTTP promises and ordinary Region/model declarations.
func PopconfirmAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"basic", "model", "async"} {
		e, err := popconfirmAuditBindings(mux, app, profile)
		if err != nil {
			return nil, err
		}
		var body templ.Component
		switch profile {
		case "basic":
			p := popconfirmAuditProps("popconfirm-basic", e)
			p.ClassNames = semantic.ClassNames{"root": "local-root", "container": "local-container", "arrow": "local-arrow", "title": "local-title", "content": "local-content", "icon": "local-icon"}
			p.Styles = semantic.Styles{"root": {"border": "1px solid rgb(217, 217, 217)"}, "container": {"padding": "18px"}, "arrow": {"opacity": "0.75"}, "title": {"font-weight": "500"}, "content": {"line-height": "24px"}, "icon": {"color": "rgb(200, 45, 65)"}}
			body = popconfirm.New(p, antgo.Text("Basic trigger"))
		case "model":
			model := state.New("popconfirm-open", false)
			locked := popconfirmAuditProps("popconfirm-locked", e)
			locked.Open = option.Some(false)
			controls := []templ.Component{}
			for _, action := range []string{"enable", "refresh"} {
				endpoint, err := event.NewEndpoint[button.Click]("/actions/popconfirm/"+action, func(context.Context, button.Click) (event.Result, error) {
					return event.Result{Fragments: []event.Fragment{event.Replace("popconfirm-audit-region", popconfirmAuditModel(e, model, true, action == "refresh"))}}, nil
				}, event.WithRegions("popconfirm-audit-region"))
				if err != nil {
					return nil, err
				}
				mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
				controls = append(controls, button.New(button.Props{ID: "popconfirm-" + action, OnClick: endpoint.Binding()}, antgo.Text(action)))
			}
			body = antgo.Group(popconfirm.New(locked, antgo.Text("Locked trigger")), antgo.Region("popconfirm-audit-region", popconfirmAuditModel(e, model, false, false)), antgo.Group(controls...))
		case "async":
			e.confirm, err = popconfirmAuditAsync(mux, app)
			if err != nil {
				return nil, err
			}
			p := popconfirmAuditProps("popconfirm-async", e)
			quiet := popconfirmAuditProps("popconfirm-quiet", e)
			quiet.OkButtonLoading = &button.LoadingConfig{}
			override := popconfirmAuditProps("popconfirm-overrides", e)
			override.OkButtonProps = &button.Props{ID: "popconfirm-overrides-ok", Type: button.Dashed, Size: button.Large, Danger: true, OnClick: e.ok, Attrs: templ.Attributes{"data-action": "ok"}}
			override.CancelButtonProps = &button.Props{ID: "popconfirm-overrides-cancel", Type: button.Text, Danger: true, OnClick: e.cancelButton, Attrs: templ.Attributes{"data-action": "cancel"}}
			body = antgo.Group(popconfirm.New(p, antgo.Text("Async trigger")), popconfirm.New(quiet, antgo.Text("No loading override")), popconfirm.New(override, antgo.Text("Button overrides")))
		}
		provider := config.Props{ID: "popconfirm-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "popconfirm-audit"}}, Popconfirm: &config.PopconfirmConfig{Config: semantic.Config{Class: "popconfirm-provider", ClassNames: semantic.ClassNames{"root": "provider-root", "title": "provider-title", "icon": "provider-icon"}, Styles: semantic.Styles{"container": {"padding": "14px"}, "content": {"color": "rgb(75, 65, 95)"}}}}}
		if profile == "basic" {
			provider.Direction = config.RTL
		}
		scenes = append(scenes, Scenario{ID: "popconfirm-" + profile + "-demo", Title: profile, Description: "Popconfirm callbacks, model and asynchronous HTTP", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "popconfirm-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "20px", "align-items": "flex-start"}}, body, button.New(button.Props{ID: "popconfirm-outside"}, antgo.Text("Outside"))))})
	}
	return scenes, nil
}
