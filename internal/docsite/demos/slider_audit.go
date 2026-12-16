package demos

import (
	"context"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

func sliderAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/slider/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func sliderAuditProps[T any](mux *http.ServeMux, app *antgo.App, profile, id string) (slider.Props[T], error) {
	p := slider.Props[T]{ID: id, Key: key.String(id), Style: semantic.Style{"width": "440px"}, AriaLabelForHandle: id}
	var err error
	for name, target := range map[string]*event.Binding[slider.Change[T]]{"before": &p.OnBeforeChange, "change": &p.OnChange, "after": &p.OnAfterChange, "complete": &p.OnChangeComplete} {
		if *target, err = sliderAuditEndpoint[slider.Change[T]](mux, app, profile, id+"/"+name); err != nil {
			return p, err
		}
	}
	if p.OnFocus, err = sliderAuditEndpoint[event.DOMEvent](mux, app, profile, id+"/focus"); err != nil {
		return p, err
	}
	if p.OnBlur, err = sliderAuditEndpoint[event.DOMEvent](mux, app, profile, id+"/blur"); err != nil {
		return p, err
	}
	return p, nil
}

func sliderAuditNote(id, initial string) content.Node {
	return content.View(input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some(initial), Attrs: templ.Attributes{"aria-label": id}, Style: semantic.Style{"width": "80px"}}))
}

func sliderAuditModel(p slider.Props[float64], updated bool) templ.Component {
	p.Ref, p.ID, p.Orientation = slider.NewRef("slider-model"), "", slider.Vertical
	p.Step, p.AriaLabelForHandle = option.Some(5.0), "Bound value"
	p.Tooltip = &slider.TooltipConfig{Formatter: option.Null[expr.Expression]()}
	p.Style = semantic.Style{"height": "180px", "margin-inline": "60px"}
	note := "draft"
	if updated {
		p.Max = option.Some(80.0)
		p.Style["height"] = "200px"
		note = "new server default"
	}
	p.Marks = []slider.Mark{{Value: 0, Label: content.Number(0)}, {Value: 50, Label: sliderAuditNote("slider-model-note", note)}, {Value: 100, Label: content.Text("100")}}
	return slider.New(p)
}

// SliderAudit covers native input behavior and explicit parent Region updates.
func SliderAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"interaction", "range", "model"} {
		provider := config.Props{ID: "slider-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "slider-audit"}}}
		var body templ.Component
		switch profile {
		case "interaction":
			p, err := sliderAuditProps[float64](mux, app, profile, "slider-interaction")
			if err != nil {
				return nil, err
			}
			p.DefaultValue, p.Step = option.Some(0.0), option.Some(10.0)
			q, err := sliderAuditProps[float64](mux, app, profile, "slider-controlled")
			if err != nil {
				return nil, err
			}
			q.Value, q.Step, q.Tooltip = option.Some(30.0), option.Some(10.0), &slider.TooltipConfig{Formatter: option.Null[expr.Expression]()}
			body = antgo.Group(slider.New(p), slider.New(q), slider.New(slider.Props[float64]{ID: "slider-disabled", DefaultValue: option.Some(40.0), Disabled: true, Style: semantic.Style{"width": "440px"}, AriaLabelForHandle: "Disabled value"}))
		case "range":
			p, err := sliderAuditProps[[]float64](mux, app, profile, "slider-range")
			if err != nil {
				return nil, err
			}
			p.Range, p.DefaultValue, p.Step = slider.RangeConfig{DraggableTrack: true}, option.Some([]float64{20, 60}), option.Some(10.0)
			p.AriaLabelForHandle = []string{"Range start", "Range end"}
			p.Tooltip = &slider.TooltipConfig{Formatter: option.Null[expr.Expression]()}
			p.Marks = []slider.Mark{{Value: 0, Label: content.Number(0)}, {Value: 50, Label: sliderAuditNote("slider-range-note", "range draft")}, {Value: 100, Label: content.Text("100")}}
			q, err := sliderAuditProps[[]float64](mux, app, profile, "slider-editable")
			if err != nil {
				return nil, err
			}
			q.Range, q.DefaultValue, q.Step = slider.RangeConfig{Editable: true, MinCount: option.Some(1.0), MaxCount: option.Some(3.0)}, option.Some([]float64{20, 60}), option.Some(10.0)
			q.Tooltip, q.Dots = &slider.TooltipConfig{Formatter: option.Null[expr.Expression]()}, true
			q.Marks = []slider.Mark{{Value: 0, Label: content.Number(0)}, {Value: 50, Label: content.Text("50")}, {Value: 100, Label: content.Text("100")}}
			body = antgo.Group(slider.New(p), slider.New(q))
		case "model":
			provider.Direction = config.RTL
			provider.Slider = &semantic.Config{Class: "slider-provider", ClassNames: semantic.ClassNames{"root": "provider-root", "tracks": "provider-tracks", "track": "provider-track", "rail": "provider-rail", "handle": "provider-handle"}, Styles: semantic.Styles{"rail": {"background-color": "rgb(220, 210, 240)"}, "handle": {"outline-color": "rgb(100, 60, 130)"}, "tracks": {"background-color": "rgb(245, 240, 250)"}}}
			model := state.New("slider-bound-value", 25.0)
			p, err := sliderAuditProps[float64](mux, app, profile, "slider-model")
			if err != nil {
				return nil, err
			}
			p.Bind = state.Bind(model)
			region := "slider-audit-region"
			refresh, err := event.NewEndpoint[button.Click]("/actions/slider/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(region, sliderAuditModel(p, true))}}, nil
			}, event.WithRegions(region))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			remove, err := event.NewEndpoint[button.Click]("/actions/slider/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(region, element.New("div", element.Props{ID: "slider-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions(region))
			if err != nil {
				return nil, err
			}
			mux.Handle(remove.Path(), app.EventHandler(remove))
			ref := slider.NewRef("slider-model")
			body = antgo.Group(antgo.Region(region, sliderAuditModel(p, false)),
				button.New(button.Props{ID: "slider-set", OnClick: event.Do[button.Click](state.Set(model, 60.0))}, antgo.Text("Set 60")),
				button.New(button.Props{ID: "slider-focus", OnClick: event.Do[button.Click](ref.Focus())}, antgo.Text("Focus handle")),
				button.New(button.Props{ID: "slider-blur", OnClick: event.Do[button.Click](ref.Blur())}, antgo.Text("Blur handle")),
				button.New(button.Props{ID: "slider-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")),
				button.New(button.Props{ID: "slider-remove", OnClick: remove.Binding()}, antgo.Text("Remove")))
		}
		scenes = append(scenes, Scenario{ID: "slider-" + profile + "-demo", Title: profile, Description: "Native Slider " + profile + " audit", Content: config.Provider(provider, element.New("div", element.Props{ID: "slider-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "48px", "width": "520px", "max-width": "100%"}}, body)), Wide: true})
	}
	return scenes, nil
}
