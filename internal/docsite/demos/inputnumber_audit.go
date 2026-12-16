package demos

import (
	"context"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/inputnumber"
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

func inputNumberAuditNumber(value float64) *float64 { return &value }
func inputNumberAuditText(value string) *string     { return &value }

func inputNumberAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/inputnumber/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func inputNumberAuditProps[T any](mux *http.ServeMux, app *antgo.App, profile, id string) (inputnumber.Props[T], error) {
	p := inputnumber.Props[T]{ID: id, Key: key.String(id), Attrs: templ.Attributes{"aria-label": id}}
	var err error
	if p.OnChange, err = inputNumberAuditEndpoint[inputnumber.Change[T]](mux, app, profile, id+"/change"); err != nil {
		return p, err
	}
	if p.OnInput, err = inputNumberAuditEndpoint[string](mux, app, profile, id+"/input"); err != nil {
		return p, err
	}
	if p.OnStep, err = inputNumberAuditEndpoint[inputnumber.Step](mux, app, profile, id+"/step"); err != nil {
		return p, err
	}
	if p.OnPressEnter, err = inputNumberAuditEndpoint[inputnumber.PressEnter](mux, app, profile, id+"/enter"); err != nil {
		return p, err
	}
	return p, nil
}

func inputNumberAuditModel(p inputnumber.Props[*float64], updated bool) templ.Component {
	p.Ref, p.ID = inputnumber.NewRef("inputnumber-model"), ""
	p.Min, p.Max = 0, 20
	p.Style = semantic.Style{"width": "260px"}
	prefix := "prefix draft"
	if updated {
		p.Size, p.Placeholder = config.Large, "Updated amount"
		prefix = "new server default"
	}
	p.Prefix = content.View(input.New(input.Props{ID: "inputnumber-prefix-draft", Key: key.String("prefix-draft"), DefaultValue: option.Some(prefix), Attrs: templ.Attributes{"aria-label": "prefix draft"}, Style: semantic.Style{"width": "96px"}}))
	p.Suffix = content.Text("kg")
	return inputnumber.New(p)
}

// InputNumberAudit compares local input state and explicit parent Region updates.
func InputNumberAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"numeric", "presentation", "model"} {
		provider := config.Props{ID: "inputnumber-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "inputnumber-audit"}}}
		var body templ.Component
		switch profile {
		case "numeric":
			p, err := inputNumberAuditProps[*float64](mux, app, profile, "inputnumber-numeric")
			if err != nil {
				return nil, err
			}
			p.DefaultValue, p.Min, p.Max, p.Step = option.Some(inputNumberAuditNumber(2)), 0, 5, 0.5
			q, err := inputNumberAuditProps[*float64](mux, app, profile, "inputnumber-controlled")
			if err != nil {
				return nil, err
			}
			q.Value, q.Min, q.Max = option.Some(inputNumberAuditNumber(3)), 0, 10
			r := inputnumber.Props[*float64]{ID: "inputnumber-null", Value: option.Null[*float64](), Keyboard: option.Some(false), Attrs: templ.Attributes{"aria-label": "inputnumber-null"}}
			body = antgo.Group(inputnumber.New(p), inputnumber.New(q), inputnumber.New(r))
		case "presentation":
			provider.Direction = config.RTL
			provider.InputNumber = &config.InputNumberConfig{Variant: config.Filled, Config: semantic.Config{Class: "inputnumber-provider", ClassNames: semantic.ClassNames{"root": "provider-root", "prefix": "provider-prefix", "suffix": "provider-suffix", "input": "provider-input", "actions": "provider-actions"}, Styles: semantic.Styles{"input": {"text-align": "center"}, "actions": {"color": "rgb(90, 60, 130)"}}}}
			p, err := inputNumberAuditProps[*string](mux, app, profile, "inputnumber-precise")
			if err != nil {
				return nil, err
			}
			p.StringMode, p.DefaultValue, p.Step = true, option.Some(inputNumberAuditText("1.0000000000000001")), "0.0000000000000001"
			p.Prefix, p.Suffix, p.Style = content.Text("¥"), content.Text("元"), semantic.Style{"width": "260px"}
			p.ClassNames, p.Styles = semantic.ClassNames{"input": "local-input", "suffix": "local-suffix"}, semantic.Styles{"suffix": {"color": "rgb(70, 100, 120)"}}
			q, err := inputNumberAuditProps[*float64](mux, app, profile, "inputnumber-spinner")
			if err != nil {
				return nil, err
			}
			q.Mode, q.DefaultValue, q.Min, q.Max, q.Variant, q.Size = inputnumber.Spinner, option.Some(inputNumberAuditNumber(3)), 0, 9, config.Outlined, config.Small
			q.Prefix, q.Suffix, q.Style = content.Text("#"), content.Text("件"), semantic.Style{"width": "240px"}
			body = antgo.Group(inputnumber.New(p), inputnumber.New(q), inputnumber.New(inputnumber.Props[*float64]{ID: "inputnumber-readonly", DefaultValue: option.Some(inputNumberAuditNumber(4)), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "inputnumber-readonly"}}))
		case "model":
			model := state.New("inputnumber-bound-value", inputNumberAuditNumber(4))
			p, err := inputNumberAuditProps[*float64](mux, app, profile, "inputnumber-model")
			if err != nil {
				return nil, err
			}
			p.Bind = state.Bind(model)
			region := "inputnumber-audit-region"
			refresh, err := event.NewEndpoint[button.Click]("/actions/inputnumber/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(region, inputNumberAuditModel(p, true))}}, nil
			}, event.WithRegions(region))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			remove, err := event.NewEndpoint[button.Click]("/actions/inputnumber/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(region, element.New("div", element.Props{ID: "inputnumber-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions(region))
			if err != nil {
				return nil, err
			}
			mux.Handle(remove.Path(), app.EventHandler(remove))
			ref := inputnumber.NewRef("inputnumber-model")
			body = antgo.Group(antgo.Region(region, inputNumberAuditModel(p, false)),
				button.New(button.Props{ID: "inputnumber-set", OnClick: event.Do[button.Click](state.Set(model, inputNumberAuditNumber(9)))}, antgo.Text("Set 9")),
				button.New(button.Props{ID: "inputnumber-focus", OnClick: event.Do[button.Click](ref.Focus(inputnumber.FocusOptions{Cursor: input.CursorAll, PreventScroll: true}))}, antgo.Text("Focus amount")),
				button.New(button.Props{ID: "inputnumber-blur", OnClick: event.Do[button.Click](ref.Blur())}, antgo.Text("Blur amount")),
				button.New(button.Props{ID: "inputnumber-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")),
				button.New(button.Props{ID: "inputnumber-remove", OnClick: remove.Binding()}, antgo.Text("Remove")))
		}
		scenes = append(scenes, Scenario{ID: "inputnumber-" + profile + "-demo", Title: profile, Description: "Native InputNumber " + profile + " audit", Content: config.Provider(provider, element.New("div", element.Props{ID: "inputnumber-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "24px", "width": "520px", "max-width": "100%"}}, body)), Wide: true})
	}
	return scenes, nil
}
