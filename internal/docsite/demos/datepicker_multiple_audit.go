package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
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
	"io"
	"net/http"

	"github.com/a-h/templ"
)

func datepickerMultipleAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	e, err := event.NewEndpoint[T]("/events/datepicker-multiple/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(e.Path(), app.EventHandler(e))
	return e.Binding(), nil
}

func datepickerMultipleAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string, now date.Value) (datepicker.MultipleProps, error) {
	p := datepicker.MultipleProps{Ref: datepicker.NewMultipleRef(id), Key: key.String(id), Class: id + "-root", RootClass: id + "-owner", Now: now, DefaultPickerValue: now, ValueKind: date.KindDateOnly, Placeholder: "Select dates", Style: semantic.Style{"width": "280px", "max-width": "100%"}}
	var err error
	if p.OnChange, err = datepickerMultipleAuditEndpoint[datepicker.MultipleChange](mux, app, profile, id+"/change"); err != nil {
		return p, err
	}
	if p.OnCalendarChange, err = datepickerMultipleAuditEndpoint[datepicker.MultipleCalendarChange](mux, app, profile, id+"/calendar"); err != nil {
		return p, err
	}
	if p.OnPanelChange, err = datepickerMultipleAuditEndpoint[datepicker.PanelChange](mux, app, profile, id+"/panel"); err != nil {
		return p, err
	}
	if p.OnPickerValueChange, err = datepickerMultipleAuditEndpoint[datepicker.PickerValueChange](mux, app, profile, id+"/picker"); err != nil {
		return p, err
	}
	if p.OnOpenChange, err = datepickerMultipleAuditEndpoint[datepicker.OpenChange](mux, app, profile, id+"/open"); err != nil {
		return p, err
	}
	if p.OnOk, err = datepickerMultipleAuditEndpoint[datepicker.MultipleOk](mux, app, profile, id+"/ok"); err != nil {
		return p, err
	}
	if p.OnClear, err = datepickerMultipleAuditEndpoint[datepicker.Clear](mux, app, profile, id+"/clear"); err != nil {
		return p, err
	}
	return p, nil
}

func DatePickerMultipleAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	dates := make(map[int]date.Value)
	for _, day := range []int{5, 12, 17, 18, 21} {
		value, err := date.Date(2026, 11, day)
		if err != nil {
			return nil, err
		}
		dates[day] = value
	}
	now := dates[12]
	var scenes []Scenario
	for _, profile := range []string{"selection", "overflow", "content-region"} {
		id := "dpm-" + profile
		p, err := datepickerMultipleAuditProps(mux, app, profile, id, now)
		if err != nil {
			return nil, err
		}
		provider := config.Props{ID: id + "-provider", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "datepicker-multiple-audit"}}}
		var children []templ.Component
		switch profile {
		case "selection":
			p.Bind = state.Bind(state.New(id+"-value", []date.Value(nil)))
			confirmed, err := datepickerMultipleAuditProps(mux, app, profile, id+"-confirmed", now)
			if err != nil {
				return nil, err
			}
			confirmed.DefaultValue, confirmed.Order, confirmed.NeedConfirm = option.Some([]date.Value{dates[18], dates[12]}), option.Some(false), option.Some(true)
			controlled, err := datepickerMultipleAuditProps(mux, app, profile, id+"-controlled", now)
			if err != nil {
				return nil, err
			}
			controlled.Value = option.Some([]date.Value{dates[12]})
			children = append(children, datepicker.Multiple(p), datepicker.Multiple(confirmed), datepicker.Multiple(controlled))
		case "overflow":
			p.DefaultValue, p.MaxTagCount = option.Some([]date.Value{dates[5], dates[12], dates[18], dates[21]}), 2
			responsive, err := datepickerMultipleAuditProps(mux, app, profile, id+"-responsive", now)
			if err != nil {
				return nil, err
			}
			responsive.DefaultValue, responsive.MaxTagCount, responsive.Size = p.DefaultValue, "responsive", "small"
			disabled, err := datepickerMultipleAuditProps(mux, app, profile, id+"-disabled", now)
			if err != nil {
				return nil, err
			}
			disabled.DefaultValue, disabled.MaxTagCount, disabled.Size, disabled.Disabled = p.DefaultValue, 2, "large", option.Some(true)
			children = append(children, datepicker.Multiple(p), datepicker.Multiple(responsive), datepicker.Multiple(disabled))
		case "content-region":
			ref := form.NewRef("datepicker-multiple-audit-form", option.Some(datepickerMultipleFormValues{Dates: []date.Value{dates[12], dates[18]}}))
			changed, err := datepickerMultipleAuditEndpoint[form.ValuesChange](mux, app, profile, "values")
			if err != nil {
				return nil, err
			}
			finish, err := event.NewEndpoint[form.Submit[datepickerMultipleFormValues]]("/events/datepicker-multiple/"+profile+"/finish", func(_ context.Context, data form.Submit[datepickerMultipleFormValues]) (event.Result, error) {
				if got := datepickerMultipleText(data.Values.Dates); got != "[2026-11-12, 2026-11-17, 2026-11-18]" {
					return event.Result{}, fmt.Errorf("multiple audit: typed date array = %s", got)
				}
				for _, value := range data.Values.Dates {
					if value.Kind() != date.KindDateOnly {
						return event.Result{}, fmt.Errorf("multiple audit: expected date-only leaf")
					}
				}
				return event.Result{}, nil
			})
			if err != nil {
				return nil, err
			}
			mux.Handle(finish.Path(), app.EventHandler(finish))
			p.ExtraFooter = content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				id := datepicker.ContentRole(ctx).Owner + "-footer-note"
				return input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some("Footer seed"), Attrs: templ.Attributes{"aria-label": "multiple footer draft"}, Size: "small", Style: semantic.Style{"width": "100%", "max-width": "140px", "min-width": "0"}}).Render(ctx, w)
			}))
			renderer, err := datepicker.NewMultipleRenderer("/actions/datepicker-multiple/"+profile+"/render", p, datepicker.MultipleRendererConfig{Version: "datepicker-multiple-audit@1", TagRender: func(_ context.Context, info datepicker.TagInfo) (content.Node, error) {
				return content.View(element.New("span", element.Props{Attrs: templ.Attributes{"data-dpm-tag": info.Label}, Style: semantic.Style{"display": "inline-flex", "align-items": "center", "gap": "2px"}}, info.Origin(), element.New("small", element.Props{}, antgo.Text("Go")))), nil
			}})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			body := func(revision string) templ.Component {
				actual := form.New(form.Props[datepickerMultipleFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding(), OnValuesChange: changed}, form.Item(form.ItemProps{Name: form.Path("dates"), Label: "Dates", Preserve: option.Some(false), Rules: []form.Rule{{Type: "array", Required: option.Some(true), Min: option.Some(1.0), DefaultField: &form.Rule{Type: "date"}, Message: "Choose dates"}}}, renderer.Multiple()), button.New(button.Props{ID: id + "-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("Submit dates")))
				return element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, element.New("span", element.Props{ID: id + "-revision"}, antgo.Text(revision)), actual)
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/datepicker-multiple/"+profile+"/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-multiple-audit-region", body("1"))}}, nil
			}, event.WithRegions("datepicker-multiple-audit-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/datepicker-multiple/"+profile+"/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-multiple-audit-region", element.New("div", element.Props{ID: id + "-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("datepicker-multiple-audit-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: id + "-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Region")), button.New(button.Props{ID: id + "-remove", OnClick: remove.Binding()}, antgo.Text("Remove Region")), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region("datepicker-multiple-audit-region", body("0"))))
		}
		children = append([]templ.Component{button.New(button.Props{ID: id + "-outside"}, antgo.Text("Outside picker"))}, children...)
		host := element.New("div", element.Props{ID: "datepicker-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "16px", "width": "640px", "max-width": "100%", "min-width": "0"}}, children...)
		scenes = append(scenes, Scenario{ID: "datepicker-multiple-" + profile + "-demo", Title: profile, Description: "Native DatePicker multiple " + profile + " audit", Wide: true, Content: config.Provider(provider, host)})
	}
	return scenes, nil
}
