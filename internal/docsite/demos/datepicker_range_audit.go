package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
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

func datepickerRangeAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	e, err := event.NewEndpoint[T]("/events/datepicker-range/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(e.Path(), app.EventHandler(e))
	return e.Binding(), nil
}

func datepickerRangeAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string, now date.Value) (datepicker.RangeProps, error) {
	p := datepicker.RangeProps{Ref: datepicker.NewRangeRef(id), Key: key.String(id), Class: id + "-root", RootClass: id + "-owner", Now: now, ValueKind: date.KindDateOnly, Placeholder: option.Some([2]string{"Start date", "End date"}), Style: semantic.Style{"width": "360px", "max-width": "100%"}, Styles: semantic.Styles{"popup.container": {"max-width": "calc(100vw - 80px)", "overflow-x": "auto"}}}
	var err error
	if p.OnChange, err = datepickerRangeAuditEndpoint[datepicker.RangeChange](mux, app, profile, id+"/change"); err != nil {
		return p, err
	}
	if p.OnCalendarChange, err = datepickerRangeAuditEndpoint[datepicker.RangeCalendarChange](mux, app, profile, id+"/calendar"); err != nil {
		return p, err
	}
	if p.OnPanelChange, err = datepickerRangeAuditEndpoint[datepicker.RangePanelChange](mux, app, profile, id+"/panel"); err != nil {
		return p, err
	}
	if p.OnPickerValueChange, err = datepickerRangeAuditEndpoint[datepicker.RangePickerValueChange](mux, app, profile, id+"/picker"); err != nil {
		return p, err
	}
	if p.OnOpenChange, err = datepickerRangeAuditEndpoint[datepicker.OpenChange](mux, app, profile, id+"/open"); err != nil {
		return p, err
	}
	if p.OnOk, err = datepickerRangeAuditEndpoint[datepicker.RangeOk](mux, app, profile, id+"/ok"); err != nil {
		return p, err
	}
	if p.OnClear, err = datepickerRangeAuditEndpoint[datepicker.Clear](mux, app, profile, id+"/clear"); err != nil {
		return p, err
	}
	return p, nil
}

func DatePickerRangeAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	days, err := datepickerRangeDates()
	if err != nil {
		return nil, err
	}
	var scenes []Scenario
	for _, profile := range []string{"selection", "constraints", "content-region"} {
		id := "dpr-" + profile
		p, err := datepickerRangeAuditProps(mux, app, profile, id, days[12])
		if err != nil {
			return nil, err
		}
		provider := config.Props{ID: id + "-provider", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "datepicker-range-audit"}}}
		children := []templ.Component{button.New(button.Props{ID: id + "-outside"}, antgo.Text("Outside range"))}
		switch profile {
		case "selection":
			p.Bind, p.Format = state.Bind(state.New(id+"-value", (*datepicker.RangeValue)(nil))), []string{"YYYY-MM-DD", "YYYY/MM/DD"}
			confirmed, err := datepickerRangeAuditProps(mux, app, profile, id+"-confirmed", days[12])
			if err != nil {
				return nil, err
			}
			confirmed.DefaultValue, confirmed.NeedConfirm = option.Some(datepickerRangePair(days[12], days[17])), option.Some(true)
			children = append(children, button.New(button.Props{ID: id + "-focus-start", OnClick: event.Do[button.Click](p.Ref.Focus(0, datepicker.FocusOptions{PreventScroll: true}))}, antgo.Text("Focus start")), button.New(button.Props{ID: id + "-focus-end", OnClick: event.Do[button.Click](p.Ref.Focus(1, datepicker.FocusOptions{PreventScroll: true}))}, antgo.Text("Focus end")), button.New(button.Props{ID: id + "-blur", OnClick: event.Do[button.Click](p.Ref.Blur())}, antgo.Text("Blur range")), datepicker.Range(p), datepicker.Range(confirmed))
		case "constraints":
			p.DefaultValue, p.AllowEmpty, p.Disabled = option.Some(datepickerRangePair(days[12], date.Null())), [2]bool{false, true}, [2]bool{true, false}
			limited, err := datepickerRangeAuditProps(mux, app, profile, id+"-limited", days[12])
			if err != nil {
				return nil, err
			}
			limited.MinDate, limited.MaxDate, limited.DisabledDate = days[5], days[25], datepickerRangeFromLimit()
			provider.DatePicker = &config.DatePickerConfig{Config: semantic.Config{Style: semantic.Style{"letter-spacing": "5px"}, ClassNames: semantic.ClassNames{"popup": "range-date-popup"}}, SuffixIcon: content.Text("D"), AllowClear: config.InputClearOptions{ClearIcon: content.Text("C")}}
			provider.RangePicker = &config.RangePickerConfig{Class: "range-provider", Style: semantic.Style{"letter-spacing": "0.35px"}, Variant: config.Underlined, Separator: content.Text("to")}
			children = append(children, datepicker.Range(p), datepicker.Range(limited))
		case "content-region":
			ref := form.NewRef("datepicker-range-audit-form", option.Some(datepickerRangeFormValues{Period: datepickerRangePair(days[12], days[17])}))
			changed, err := datepickerRangeAuditEndpoint[form.ValuesChange](mux, app, profile, "values")
			if err != nil {
				return nil, err
			}
			finish, err := event.NewEndpoint[form.Submit[datepickerRangeFormValues]]("/events/datepicker-range/"+profile+"/finish", func(_ context.Context, data form.Submit[datepickerRangeFormValues]) (event.Result, error) {
				if got := datepickerRangeText(data.Values.Period); got != "[2026-11-13, 2026-11-18]" {
					return event.Result{}, fmt.Errorf("range audit: typed pair = %s", got)
				}
				for _, value := range *data.Values.Period {
					if value.Kind() != date.KindDateOnly {
						return event.Result{}, fmt.Errorf("range audit: expected date-only endpoints")
					}
				}
				return event.Result{}, nil
			})
			if err != nil {
				return nil, err
			}
			mux.Handle(finish.Path(), app.EventHandler(finish))
			p.ExtraFooter = content.View(datepickerRangeFooter("Footer seed"))
			renderer, err := datepicker.NewRangeRenderer("/actions/datepicker-range/"+profile+"/render", p, datepicker.RangeRendererConfig{Version: "datepicker-range-audit@1", CellRender: datepickerRangeCell})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			body := func(revision string) templ.Component {
				actual := form.New(form.Props[datepickerRangeFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding(), OnValuesChange: changed}, form.Item(form.ItemProps{Name: form.Path("period"), Label: "Date range", Rules: []form.Rule{{Type: "array", Required: option.Some(true), Len: option.Some(2.0), DefaultField: &form.Rule{Type: "date", Required: option.Some(true)}, Message: "Choose a complete range"}}}, renderer.Range()), button.New(button.Props{ID: id + "-submit", Type: button.Primary, HTMLType: button.Submit}, antgo.Text("Submit range")))
				return datepickerNormalColumn(element.New("span", element.Props{ID: id + "-revision"}, antgo.Text(revision)), actual)
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/datepicker-range/"+profile+"/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-range-audit-region", body("1"))}}, nil
			}, event.WithRegions("datepicker-range-audit-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/datepicker-range/"+profile+"/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-range-audit-region", element.New("div", element.Props{ID: id + "-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("datepicker-range-audit-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: id + "-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Region")), button.New(button.Props{ID: id + "-remove", OnClick: remove.Binding()}, antgo.Text("Remove Region")), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region("datepicker-range-audit-region", body("0"))))
		}
		host := element.New("div", element.Props{ID: "datepicker-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "16px", "width": "640px", "max-width": "100%", "min-width": "0"}}, children...)
		scenes = append(scenes, Scenario{ID: "datepicker-range-" + profile + "-demo", Title: profile, Description: "Native DatePicker RangePicker " + profile + " audit", Wide: true, Content: config.Provider(provider, host)})
	}
	return scenes, nil
}
