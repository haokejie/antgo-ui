package demos

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/rate"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"net/http"
)

type rateAuditEvents struct {
	change event.Binding[rate.Change]
	hover  event.Binding[rate.HoverChange]
	focus  event.Binding[rate.Focus]
	blur   event.Binding[rate.Blur]
	key    event.Binding[rate.KeyDown]
	enter  event.Binding[rate.MouseEnter]
	leave  event.Binding[rate.MouseLeave]
}

func (e rateAuditEvents) props(id string) rate.Props {
	return rate.Props{ID: id, OnChange: e.change, OnHoverChange: e.hover, OnFocus: e.focus, OnBlur: e.blur, OnKeyDown: e.key, OnMouseEnter: e.enter, OnMouseLeave: e.leave}
}
func rateAuditEndpoint[E any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E]("/events/rate/"+profile+"/"+name, func(context.Context, E) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
func rateAuditCallbacks(mux *http.ServeMux, app *antgo.App, profile string) (rateAuditEvents, error) {
	var result rateAuditEvents
	var err error
	if result.change, err = rateAuditEndpoint[rate.Change](mux, app, profile, "change"); err != nil {
		return result, err
	}
	if result.hover, err = rateAuditEndpoint[rate.HoverChange](mux, app, profile, "hover"); err != nil {
		return result, err
	}
	if result.focus, err = rateAuditEndpoint[rate.Focus](mux, app, profile, "focus"); err != nil {
		return result, err
	}
	if result.blur, err = rateAuditEndpoint[rate.Blur](mux, app, profile, "blur"); err != nil {
		return result, err
	}
	if result.key, err = rateAuditEndpoint[rate.KeyDown](mux, app, profile, "key"); err != nil {
		return result, err
	}
	if result.enter, err = rateAuditEndpoint[rate.MouseEnter](mux, app, profile, "enter"); err != nil {
		return result, err
	}
	if result.leave, err = rateAuditEndpoint[rate.MouseLeave](mux, app, profile, "leave"); err != nil {
		return result, err
	}
	return result, nil
}
func rateAuditPointer(events rateAuditEvents) templ.Component {
	half := events.props("rate-pointer")
	half.DefaultValue = option.Some(2.5)
	half.AllowHalf = true
	half.Tooltips = []any{"one", "two", "three", "four", "five"}
	controlled := rate.Props{ID: "rate-controlled", Value: option.Some(2.0), AllowClear: option.Some(false), OnChange: events.change}
	return antgo.Group(rate.New(half), rate.New(controlled), rate.New(rate.Props{ID: "rate-empty", Count: option.Some(0)}), rate.New(rate.Props{ID: "rate-null", Count: option.Some(3), Value: option.Null[float64](), AllowHalf: true}))
}
func rateAuditKeyboard(events rateAuditEvents) templ.Component {
	rtl := events.props("rate-rtl")
	rtl.Disabled = option.Some(false)
	rtl.AllowHalf = true
	disabled := events.props("rate-disabled")
	disabled.DefaultValue = option.Some(2.0)
	noKey := events.props("rate-nokey")
	noKey.Disabled = option.Some(false)
	noKey.DefaultValue = option.Some(1.5)
	noKey.Count = option.Some(3)
	noKey.Keyboard = option.Some(false)
	noKey.Character = content.Text("A")
	noKey.AllowHalf = true
	noKey.Size = config.Small
	return antgo.Group(rate.New(rtl), rate.New(disabled), rate.New(noKey), rate.New(rate.Props{ID: "rate-large", Disabled: option.Some(false), Size: config.Large, DefaultValue: option.Some(3.8), AllowHalf: true}))
}
func rateAuditModel(updated bool, model state.Ref[float64], disabled state.Ref[bool], events rateAuditEvents) templ.Component {
	bound := events.props("rate-model")
	bound.Ref = rate.NewRef("rate-model")
	bound.ID = ""
	bound.Key = key.String("bound")
	bound.Bind = state.Bind(model)
	bound.DisabledWhen = state.Truth(disabled)
	bound.AllowHalf = true
	bound.AutoFocus = true
	if updated {
		bound.Count = option.Some(4)
		bound.Size = config.Large
	}
	character := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role, ok := rate.CharacterRole(ctx)
		if !ok {
			return fmt.Errorf("rate audit: missing character role")
		}
		return input.New(input.Props{ID: "rate-character-" + role.Half, DefaultValue: option.Some("draft"), Style: semantic.Style{"width": "36px"}}).Render(ctx, w)
	}))
	return antgo.Group(rate.New(bound), rate.New(rate.Props{ID: "rate-character", Key: key.String("character"), Count: option.Some(1), DefaultValue: option.Some(0.5), AllowHalf: true, Character: character}))
}

type rateAuditRecord struct {
	Score float64 `json:"score"`
	Note  string  `json:"note"`
}

func rateAuditForm(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	ref := form.NewRef[rateAuditRecord]("rating-edit", option.Some(rateAuditRecord{Score: 2.5}))
	renderer, err := rate.NewRenderer("/queries/rate/form", rate.Props{
		Ref: rate.NewRef("review-score"), AllowHalf: true,
		Character: rate.CharacterFunc(func(info rate.CharacterInfo) content.Node {
			score, err := info.Value.Float64()
			if err != nil {
				return content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { return err }))
			}
			text := "☆"
			if float64(info.Index) < score {
				text = "★"
			}
			return content.View(element.HTML("span")(templ.Attributes{"data-rating": fmt.Sprint(score)}, antgo.Text(text)))
		}),
	}, rate.RendererConfig{Version: "review@1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	body := func() templ.Component {
		return form.New(form.Props[rateAuditRecord]{Ref: ref, Layout: "vertical"},
			form.Item(form.ItemProps{Name: form.Path("score"), Label: "Rating", Rules: []form.Rule{form.Required("Select a score")}}, renderer.Rate()),
			form.Item(form.ItemProps{Name: form.Path("note"), Label: "Review"}, input.New(input.Props{ID: "review-note"})),
		)
	}
	endpoint, err := event.NewEndpoint[button.Click]("/actions/rate/review", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("review-section", body())}}, nil
	}, event.WithRegions("review-section"))
	if err != nil {
		return nil, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return antgo.Group(antgo.Region("review-section", body()),
		button.New(button.Props{ID: "review-refresh", OnClick: endpoint.Binding()}, antgo.Text("Refresh")),
		button.New(button.Props{ID: "review-set", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("score"), 4.5))}, antgo.Text("Set 4.5")),
		button.New(button.Props{ID: "review-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("Reset")),
	), nil
}

func RateAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"pointer", "keyboard", "model", "form"} {
		events, err := rateAuditCallbacks(mux, app, profile)
		if err != nil {
			return nil, err
		}
		var body templ.Component
		provider := config.Props{ID: "rate-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "rate-audit"}}, Rate: &semantic.Config{Class: "rate-provider"}}
		switch profile {
		case "form":
			body, err = rateAuditForm(mux, app)
			if err != nil {
				return nil, err
			}
		case "pointer":
			body = rateAuditPointer(events)
		case "keyboard":
			provider.Direction = config.RTL
			provider.ComponentDisabled = option.Some(true)
			body = antgo.Group(rateAuditKeyboard(events), button.New(button.Props{ID: "rate-disabled-focus", Disabled: option.Some(false), OnClick: event.Do[button.Click](rate.NewRef("rate-disabled").Focus())}, antgo.Text("Disabled focus")), button.New(button.Props{ID: "rate-disabled-blur", Disabled: option.Some(false), OnClick: event.Do[button.Click](rate.NewRef("rate-disabled").Blur())}, antgo.Text("Disabled blur")))
		case "model":
			model, disabled := state.New("rate-model-value", 3.5), state.New("rate-model-disabled", false)
			region := "rate-audit-region"
			refresh, err := event.NewEndpoint[button.Click]("/actions/rate/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(region, rateAuditModel(true, model, disabled, events))}}, nil
			}, event.WithRegions(region))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			body = antgo.Group(antgo.Region(region, rateAuditModel(false, model, disabled, events)), button.New(button.Props{ID: "rate-model-value", OnClick: event.Do[button.Click](state.Set(model, 1.5))}, antgo.Text("Set 1.5")), button.New(button.Props{ID: "rate-model-disable", OnClick: event.Do[button.Click](state.Set(disabled, true))}, antgo.Text("Disable")), button.New(button.Props{ID: "rate-model-focus", OnClick: event.Do[button.Click](rate.NewRef("rate-model").Focus())}, antgo.Text("Focus")), button.New(button.Props{ID: "rate-model-blur", OnClick: event.Do[button.Click](rate.NewRef("rate-model").Blur())}, antgo.Text("Blur")), button.New(button.Props{ID: "rate-model-region", OnClick: refresh.Binding()}, antgo.Text("Region")))
		}
		scenes = append(scenes, Scenario{ID: "rate-" + profile + "-demo", Title: profile, Description: "Native Rate " + profile + " audit", Content: config.Provider(provider, element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "24px", "width": "480px", "max-width": "100%"}}, body)), Wide: true})
	}
	return scenes, nil
}
