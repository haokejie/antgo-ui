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
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"net/http"

	"github.com/a-h/templ"
)

func datepickerAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	e, err := event.NewEndpoint[T]("/events/datepicker/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(e.Path(), app.EventHandler(e))
	return e.Binding(), nil
}

func datepickerAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string, now date.Value) (datepicker.Props, error) {
	p := datepicker.Props{Ref: datepicker.NewRef(id), Key: key.String(id), Class: id + "-root", RootClass: id + "-owner", Now: now, ValueKind: date.KindDateOnly, Placeholder: "Select date", Style: semantic.Style{"width": "280px", "max-width": "100%"}}
	var err error
	if p.OnChange, err = datepickerAuditEndpoint[datepicker.Change](mux, app, profile, id+"/change"); err != nil {
		return p, err
	}
	if p.OnCalendarChange, err = datepickerAuditEndpoint[datepicker.CalendarChange](mux, app, profile, id+"/calendar"); err != nil {
		return p, err
	}
	if p.OnPanelChange, err = datepickerAuditEndpoint[datepicker.PanelChange](mux, app, profile, id+"/panel"); err != nil {
		return p, err
	}
	if p.OnPickerValueChange, err = datepickerAuditEndpoint[datepicker.PickerValueChange](mux, app, profile, id+"/picker"); err != nil {
		return p, err
	}
	if p.OnOpenChange, err = datepickerAuditEndpoint[datepicker.OpenChange](mux, app, profile, id+"/open"); err != nil {
		return p, err
	}
	if p.OnOk, err = datepickerAuditEndpoint[datepicker.Ok](mux, app, profile, id+"/ok"); err != nil {
		return p, err
	}
	if p.OnClear, err = datepickerAuditEndpoint[datepicker.Clear](mux, app, profile, id+"/clear"); err != nil {
		return p, err
	}
	return p, nil
}

func datepickerAuditField(seed, part string, changed event.Binding[input.Change]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role := datepicker.ContentRole(ctx)
		identity := role.Owner + "-" + part
		if part == "cell" {
			identity += "-" + role.CellKey
		}
		return input.New(input.Props{ID: identity, Key: key.String(identity), DefaultValue: option.Some(seed), OnChange: changed, Attrs: templ.Attributes{"aria-label": part + " draft", "data-dp-draft": part}, Size: "small", Style: semantic.Style{"width": "100%", "max-width": "140px", "min-width": "0", "padding-inline": "2px"}}).Render(ctx, w)
	})
}

func DatePickerAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	now, err := date.Date(2026, 11, 12)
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
	sixteenth, err := date.Date(2026, 11, 16)
	if err != nil {
		return nil, err
	}
	var scenes []Scenario
	for _, profile := range []string{"basic", "limits", "content", "form-region"} {
		id := "dp-" + profile
		p, err := datepickerAuditProps(mux, app, profile, id, now)
		if err != nil {
			return nil, err
		}
		provider := config.Props{ID: id + "-provider", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "datepicker-audit"}}}
		var children []templ.Component
		switch profile {
		case "basic":
			p.Bind = state.Bind(state.New(id+"-value", date.Null()))
			children = append(children, datepicker.New(p), button.New(button.Props{ID: id + "-focus", OnClick: event.Do[button.Click](p.Ref.Focus(datepicker.FocusOptions{PreventScroll: true}))}, antgo.Text("Focus picker")), button.New(button.Props{ID: id + "-blur", OnClick: event.Do[button.Click](p.Ref.Blur())}, antgo.Text("Blur picker")))
		case "limits":
			p.DefaultValue, p.MinDate, p.MaxDate, p.NeedConfirm = now, first, last, option.Some(true)
			p.Format, p.PreserveInvalidOnBlur = []string{"YYYY/MM/DD", "YYYY-MM-DD"}, true
			p.DisabledDate = expr.Call("equal", expr.Get(expr.Get(expr.Get(expr.Value(), expr.Literal("date")), expr.Literal("civil")), expr.Literal("day")), expr.Literal(15))
			controlled, err := datepickerAuditProps(mux, app, profile, id+"-controlled", now)
			if err != nil {
				return nil, err
			}
			controlled.Value, controlled.AllowClear = now, false
			children = append(children, datepicker.New(p), datepicker.New(controlled))
		case "content":
			p.Bind = state.Bind(state.New(id+"-value", now))
			p.Prefix = content.Text("Date")
			p.ClassNames = semantic.ClassNames{"root": "local-picker", "popup": "local-popup", "input": "local-input"}
			p.Styles = semantic.Styles{"popup.root": {"color": "rgb(30, 60, 90)"}, "input": {"letter-spacing": "0.2px"}}
			p.PopupClassName, p.DropdownClassName = "chosen-popup", "ignored-popup"
			p.PopupStyle = semantic.Style{"color": "rgb(90, 60, 30)", "z-index": "1357"}
			provider.Direction = config.RTL
			provider.DatePicker = &config.DatePickerConfig{Config: semantic.Config{Class: "provider-picker", Style: semantic.Style{"letter-spacing": "0.15px"}, ClassNames: semantic.ClassNames{"popup": "provider-popup", "prefix": "provider-prefix", "input": "provider-input", "suffix": "provider-suffix", "popup.header": "provider-header", "popup.body": "provider-body", "popup.content": "provider-content", "popup.item": "provider-item", "popup.footer": "provider-footer", "popup.container": "provider-container"}, Styles: semantic.Styles{"popup.root": {"border": "3px solid rgb(120, 60, 30)"}, "popup.header": {"font-weight": "500"}}}, Variant: config.Filled, SuffixIcon: content.Text("Suffix"), ClearIcon: content.Text("X"), AllowClear: config.InputClearOptions{}}
			changed, err := datepickerAuditEndpoint[input.Change](mux, app, profile, id+"/input")
			if err != nil {
				return nil, err
			}
			renderer, err := datepicker.NewRenderer("/actions/datepicker/content/render", p, datepicker.RendererConfig{Version: "datepicker-audit@1", CellRender: func(_ context.Context, value date.Value, info datepicker.CellInfo) (content.Node, error) {
				c, ok := value.Civil()
				if !ok {
					return content.Node{}, fmt.Errorf("datepicker audit: missing cell date")
				}
				if info.Type == datepicker.Date && c.Day == 12 {
					return content.View(datepickerAuditField("Cell seed", "cell", changed)), nil
				}
				return content.View(info.Origin()), nil
			}, RenderExtraFooter: func(context.Context, datepicker.PanelMode) (content.Node, error) {
				return content.View(datepickerAuditField("Footer seed", "footer", changed)), nil
			}})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			children = append(children, renderer.DatePicker())
		case "form-region":
			ref := form.NewRef("datepicker-audit-form", option.Some(datepickerNormalFormValues{Appointment: date.Null()}))
			changed, err := datepickerAuditEndpoint[form.ValuesChange](mux, app, profile, "values")
			if err != nil {
				return nil, err
			}
			finish, err := event.NewEndpoint[form.Submit[datepickerNormalFormValues]]("/events/datepicker/form-region/finish", func(_ context.Context, data form.Submit[datepickerNormalFormValues]) (event.Result, error) {
				if data.Values.Appointment.Kind() != date.KindDateOnly || datepickerNormalText(data.Values.Appointment) != "2026-11-16" {
					return event.Result{}, fmt.Errorf("datepicker audit: typed submit = %s %s, want date-only 2026-11-16", data.Values.Appointment.Kind(), datepickerNormalText(data.Values.Appointment))
				}
				return event.Result{}, nil
			})
			if err != nil {
				return nil, err
			}
			mux.Handle(finish.Path(), app.EventHandler(finish))
			p.PreserveInvalidOnBlur = true
			p.ExtraFooter = content.View(datepickerAuditField("Region seed", "footer", event.Binding[input.Change]{}))
			body := func(revision string) templ.Component {
				normalize := expr.If(expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("civil")), expr.Literal("day")), expr.Literal(14)), expr.Literal(sixteenth), expr.Value())
				actual := form.New(form.Props[datepickerNormalFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding(), OnValuesChange: changed}, form.Item(form.ItemProps{Name: form.Path("appointment"), Label: "Appointment", NormalizeExpr: normalize, HasFeedback: option.Some(true), Rules: []form.Rule{{Type: "date", Required: option.Some(true), Message: "Choose a date"}}}, datepicker.New(p)), button.New(button.Props{ID: id + "-submit", Type: button.Primary, HTMLType: button.Submit}, antgo.Text("Submit form")))
				return element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, element.New("span", element.Props{ID: id + "-revision"}, antgo.Text(revision)), actual)
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/datepicker/form-region/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-audit-region", body("1"))}}, nil
			}, event.WithRegions("datepicker-audit-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/datepicker/form-region/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-audit-region", element.New("div", element.Props{ID: id + "-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("datepicker-audit-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: id + "-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Region")), button.New(button.Props{ID: id + "-remove", OnClick: remove.Binding()}, antgo.Text("Remove Region")), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region("datepicker-audit-region", body("0"))))
		}
		host := element.New("div", element.Props{ID: "datepicker-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "16px", "width": "640px", "max-width": "100%", "min-width": "0"}}, children...)
		scenes = append(scenes, Scenario{ID: "datepicker-" + profile + "-demo", Title: profile, Description: "Native DatePicker single " + profile + " audit", Wide: true, Content: config.Provider(provider, host)})
	}
	return scenes, nil
}
