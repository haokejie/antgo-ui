package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/calendar"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"

	"github.com/a-h/templ"
)

func calendarAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/calendar/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
func calendarAuditDateText(value date.Value) string {
	civil, ok := value.Civil()
	if !ok {
		return string(value.Kind())
	}
	return fmt.Sprintf("%04d-%02d-%02d", civil.Year, civil.Month, civil.Day)
}
func calendarAuditField(identity, seed, part string, changed event.Binding[input.Change]) templ.Component {
	return input.New(input.Props{Key: key.String(identity), DefaultValue: option.Some(seed), OnChange: changed, Attrs: templ.Attributes{"data-cal-" + part: "true", "aria-label": part + " draft"}, Style: semantic.Style{"width": "100%", "max-width": "180px", "min-width": "0", "padding-inline": "2px"}})
}

func CalendarAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	selected, err := date.Date(2026, 11, 12)
	if err != nil {
		return nil, err
	}
	now, err := date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 12})
	if err != nil {
		return nil, err
	}
	first, err := date.Date(2026, 11, 5)
	if err != nil {
		return nil, err
	}
	last, err := date.Date(2026, 11, 25)
	if err != nil {
		return nil, err
	}
	december, err := date.Date(2026, 12, 12)
	if err != nil {
		return nil, err
	}
	var scenes []Scenario
	for _, profile := range []string{"basic", "limits", "content", "region"} {
		id := "cl-" + profile
		p := calendar.Props{ID: id, Key: key.String(id), Class: id + "-root", DefaultValue: selected, Now: now, Fullscreen: option.Some(false), Style: semantic.Style{"width": "100%", "min-width": "0"}}
		p.OnChange, err = calendarAuditEndpoint[calendar.Change](mux, app, profile, id+"/change")
		if err != nil {
			return nil, err
		}
		p.OnPanelChange, err = calendarAuditEndpoint[calendar.PanelChange](mux, app, profile, id+"/panel")
		if err != nil {
			return nil, err
		}
		p.OnSelect, err = calendarAuditEndpoint[calendar.Select](mux, app, profile, id+"/select")
		if err != nil {
			return nil, err
		}
		provider := config.Props{ID: id + "-provider", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "calendar-audit"}}}
		var children []templ.Component
		switch profile {
		case "basic":
			children = append(children, calendar.New(p))
		case "limits":
			p.ShowWeek, p.ValidRange = true, &[2]date.Value{first, last}
			p.DisabledDate = expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("civil")), expr.Literal("day")), expr.Literal(15))
			children = append(children, calendar.New(p))
		case "content":
			changed, err := calendarAuditEndpoint[input.Change](mux, app, profile, id+"/input")
			if err != nil {
				return nil, err
			}
			headerChanged, err := calendarAuditEndpoint[input.Change](mux, app, profile, id+"/header-input")
			if err != nil {
				return nil, err
			}
			p.Fullscreen = option.Some(true)
			p.Bind, p.BindMode = state.Bind(state.New(id+"-value", selected)), state.Bind(state.New(id+"-mode", calendar.Month))
			p.ClassNames = semantic.ClassNames{"root": "local-calendar", "itemContent": "local-item-content"}
			p.Styles = semantic.Styles{"root": {"border-radius": "9px"}, "itemContent": {"color": "rgb(30, 60, 90)"}}
			provider.Direction = config.RTL
			provider.Calendar = &semantic.Config{Class: "provider-calendar", Style: semantic.Style{"letter-spacing": "0.2px"}, ClassNames: semantic.ClassNames{"body": "provider-body", "item": "provider-item"}, Styles: semantic.Styles{"header": {"outline-color": "rgb(90, 60, 30)"}, "itemContent": {"font-weight": "500"}}}
			renderer, err := calendar.NewRenderer("/actions/calendar/content/render", p, calendar.RendererConfig{Version: "calendar-audit@1", CellRender: func(_ context.Context, value date.Value, info calendar.CellInfo) (content.Node, error) {
				civil, ok := value.Civil()
				if !ok {
					return content.Node{}, fmt.Errorf("calendar audit: missing cell date")
				}
				if info.Type == "month" {
					return content.Text(fmt.Sprintf("Month %d", civil.Month)), nil
				}
				if civil.Day == 12 {
					return content.View(calendarAuditField("cl-content-cell-"+calendarAuditDateText(value), "Cell seed", "cell", changed)), nil
				}
				return content.Text(fmt.Sprintf("Note %d", civil.Day)), nil
			}, HeaderRender: func(_ context.Context, info calendar.HeaderInfo) (templ.Component, error) {
				return element.New("div", element.Props{ID: "cl-content-header", Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "align-items": "center", "gap": "8px", "padding": "8px", "width": "100%", "min-width": "0"}}, element.New("strong", element.Props{ID: "cl-content-value"}, antgo.Text(calendarAuditDateText(info.Value)+" "+string(info.Type))), calendarAuditField("cl-content-header-field", "Header seed", "header", headerChanged), button.New(button.Props{ID: "cl-content-december", Size: "small", OnClick: event.Do[button.Click](info.Change(december))}, antgo.Text("December")), button.New(button.Props{ID: "cl-content-year", Size: "small", OnClick: event.Do[button.Click](info.ChangeMode(calendar.Year))}, antgo.Text("Year"))), nil
			}})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			children = append(children, renderer.Calendar())
		case "region":
			changed, err := calendarAuditEndpoint[input.Change](mux, app, profile, id+"/input")
			if err != nil {
				return nil, err
			}
			p.Bind, p.BindMode = state.Bind(state.New(id+"-value", selected)), state.Bind(state.New(id+"-mode", calendar.Month))
			p.Cells = []calendar.Cell{{Value: selected, Mode: calendar.Month, Content: content.View(calendarAuditField("cl-region-cell", "Region seed", "cell", changed))}}
			body := func(revision string) templ.Component {
				return antgo.Group(element.New("span", element.Props{ID: "cl-region-revision"}, antgo.Text(revision)), calendar.New(p))
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/calendar/region/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("cl-region-host", body("1"))}}, nil
			}, event.WithRegions("cl-region-host"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/calendar/region/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("cl-region-host", element.New("div", element.Props{ID: "cl-region-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("cl-region-host"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: "cl-region-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")), button.New(button.Props{ID: "cl-region-remove", OnClick: remove.Binding()}, antgo.Text("Remove")), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "min-width": "0"}}, antgo.Region("cl-region-host", body("0"))))
		}
		scenes = append(scenes, Scenario{ID: "calendar-" + profile + "-demo", Title: profile, Description: "Native Calendar " + profile + " audit; explicit 2026-11-12 UTC/snapshot clock domain", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "calendar-audit-host", Style: semantic.Style{"position": "relative", "display": "flex", "flex-direction": "column", "align-items": "stretch", "gap": "16px", "width": "640px", "max-width": "100%", "min-width": "0"}}, children...))})
	}
	return scenes, nil
}
