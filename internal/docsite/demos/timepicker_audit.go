package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/calendar"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/timepicker"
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
	"github.com/haokejie/antgo-ui/value"
	"io"
	"net/http"
	"time"

	"github.com/a-h/templ"
)

func timepickerAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	e, err := event.NewEndpoint[T]("/events/timepicker/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(e.Path(), app.EventHandler(e))
	return e.Binding(), nil
}

func timepickerAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string, now date.Value) (timepicker.Props, error) {
	p := timepicker.Props{Ref: timepicker.NewRef(id), Key: key.String(id), Class: id + "-root", RootClass: id + "-owner", Now: now, ValueKind: date.KindLocalDateTime, Placeholder: "Select time", Style: semantic.Style{"width": "280px", "max-width": "100%"}}
	var err error
	if p.OnChange, err = timepickerAuditEndpoint[timepicker.Change](mux, app, profile, id+"/change"); err != nil {
		return p, err
	}
	if p.OnCalendarChange, err = timepickerAuditEndpoint[timepicker.CalendarChange](mux, app, profile, id+"/calendar"); err != nil {
		return p, err
	}
	if p.OnPanelChange, err = timepickerAuditEndpoint[timepicker.PanelChange](mux, app, profile, id+"/panel"); err != nil {
		return p, err
	}
	if p.OnPickerValueChange, err = timepickerAuditEndpoint[timepicker.PickerValueChange](mux, app, profile, id+"/picker"); err != nil {
		return p, err
	}
	if p.OnOpenChange, err = timepickerAuditEndpoint[timepicker.OpenChange](mux, app, profile, id+"/open"); err != nil {
		return p, err
	}
	if p.OnOk, err = timepickerAuditEndpoint[timepicker.Ok](mux, app, profile, id+"/ok"); err != nil {
		return p, err
	}
	if p.OnClear, err = timepickerAuditEndpoint[timepicker.Clear](mux, app, profile, id+"/clear"); err != nil {
		return p, err
	}
	return p, nil
}

func timepickerAuditField(seed, part string, changed event.Binding[input.Change]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role := timepicker.ContentRole(ctx)
		identity := role.Owner + "-" + part
		if part == "cell" {
			number, err := role.Unit.Float64()
			if err != nil {
				return err
			}
			identity += fmt.Sprintf("-%s-%g", role.SubType, number)
		}
		return input.New(input.Props{ID: identity, Key: key.String(identity), DefaultValue: option.Some(seed), OnChange: changed, Attrs: templ.Attributes{"aria-label": part + " draft", "data-tp-draft": part}, Size: "small", Style: semantic.Style{"width": "100%", "max-width": "140px", "min-width": "0", "padding-inline": "2px"}}).Render(ctx, w)
	})
}

func timepickerAuditNormalize() expr.Expression {
	civil := expr.Get(expr.Value(), expr.Literal("civil"))
	fields := map[string]expr.Expression{}
	for _, name := range []string{"year", "month", "day", "minute", "second", "millisecond"} {
		fields[name] = expr.Get(civil, expr.Literal(name))
	}
	fields["hour"] = expr.Literal(9)
	normalized := expr.Object(map[string]expr.Expression{"kind": expr.Literal("local-datetime"), "civil": expr.Object(fields)})
	return expr.If(expr.Call("equal", expr.Get(expr.Value(), expr.Literal("kind")), expr.Literal("local-datetime")), expr.If(expr.Call("equal", expr.Get(civil, expr.Literal("hour")), expr.Literal(8)), normalized, expr.Value()), expr.Value())
}

func TimePickerAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	now, err := timepickerNormalValue(12, 34, 56, 0)
	if err != nil {
		return nil, err
	}
	selected, err := timepickerNormalValue(14, 30, 40, 200)
	if err != nil {
		return nil, err
	}
	var scenes []Scenario
	for _, profile := range []string{"basic", "columns", "content", "form-region", "zone"} {
		id := "tp-" + profile
		p, err := timepickerAuditProps(mux, app, profile, id, now)
		if err != nil {
			return nil, err
		}
		p.DefaultOpenValue = now
		provider := config.Props{ID: id + "-provider", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "timepicker-audit"}}}
		var children []templ.Component
		switch profile {
		case "basic":
			p.Bind = state.Bind(state.New(id+"-value", date.Null()))
			p.Format = []string{"HH:mm:ss", "HH:mm"}
			children = append(children, timepicker.New(p), button.New(button.Props{ID: id + "-focus", OnClick: event.Do[button.Click](p.Ref.Focus(timepicker.FocusOptions{PreventScroll: true}))}, antgo.Text("Focus picker")), button.New(button.Props{ID: id + "-blur", OnClick: event.Do[button.Click](p.Ref.Blur())}, antgo.Text("Blur picker")))
		case "zone":
			const zone = "America/New_York"
			spring, e := date.Zoned(time.Date(2024, 3, 9, 14, 30, 0, 0, time.UTC).UnixMilli(), zone, time.LoadLocation)
			if e != nil {
				return nil, e
			}
			fold, e := date.Zoned(time.Date(2024, 11, 3, 6, 30, 0, 0, time.UTC).UnixMilli(), zone, time.LoadLocation)
			if e != nil {
				return nil, e
			}
			p.ValueKind, p.ValueZone, p.Now, p.DefaultOpenValue, p.DefaultValue, p.Format = date.KindZonedInstant, zone, fold, fold, fold, "HH:mm"
			p.Addon = content.Text("Named zone")
			p.OnSelect, e = timepickerAuditEndpoint[timepicker.Select](mux, app, profile, id+"/select")
			if e != nil {
				return nil, e
			}
			dates, e := timepickerAuditEndpoint[datepicker.Change](mux, app, profile, "date/change")
			if e != nil {
				return nil, e
			}
			days, e := timepickerAuditEndpoint[calendar.Select](mux, app, profile, "calendar/select")
			if e != nil {
				return nil, e
			}
			children = append(children, timepicker.New(p),
				datepicker.New(datepicker.Props{ID: "dp-zone", Now: spring, DefaultValue: spring, OnChange: dates}),
				calendar.New(calendar.Props{ID: "cal-zone", Now: spring, DefaultValue: spring, OnSelect: days, Fullscreen: option.Some(false)}))
		case "columns":
			p.DefaultValue, p.Format = selected, "hh:mm:ss.SSS A"
			p.Use12Hours, p.ShowMillisecond = option.Some(true), option.Some(true)
			p.HourStep, p.MinuteStep, p.SecondStep, p.MillisecondStep = option.Some(2), option.Some(15), option.Some(10), option.Some(100)
			p.HideDisabledOptions, p.ChangeOnScroll = true, true
			p.DisabledTime = timepicker.DisabledTime{Hours: expr.Literal([]int{0, 2, 4, 6, 8, 10}), Minutes: expr.If(expr.Call("equal", expr.Get(expr.Value(), expr.Literal("hour")), expr.Literal(14)), expr.Literal([]int{15}), expr.Literal([]int{})), Seconds: expr.If(expr.Call("equal", expr.Get(expr.Value(), expr.Literal("minute")), expr.Literal(30)), expr.Literal([]int{20}), expr.Literal([]int{})), Milliseconds: expr.If(expr.Call("equal", expr.Get(expr.Value(), expr.Literal("second")), expr.Literal(40)), expr.Literal([]int{100, 300}), expr.Literal([]int{}))}
			d := datepicker.Props{ID: "tp-datetime", Key: key.String("tp-datetime"), Class: "tp-datetime-root", RootClass: "tp-datetime-owner", DefaultValue: selected, Now: now, ValueKind: date.KindLocalDateTime, Format: "YYYY-MM-DD HH:mm:ss", ShowTime: datepicker.TimeOptions{MinuteStep: option.Some(15), DefaultOpenValue: now}, Placeholder: "Select date and time", Style: semantic.Style{"width": "320px", "max-width": "100%"}}
			if d.OnChange, err = timepickerAuditEndpoint[datepicker.Change](mux, app, profile, "tp-datetime/change"); err != nil {
				return nil, err
			}
			if d.OnCalendarChange, err = timepickerAuditEndpoint[datepicker.CalendarChange](mux, app, profile, "tp-datetime/calendar"); err != nil {
				return nil, err
			}
			if d.OnOpenChange, err = timepickerAuditEndpoint[datepicker.OpenChange](mux, app, profile, "tp-datetime/open"); err != nil {
				return nil, err
			}
			if d.OnOk, err = timepickerAuditEndpoint[datepicker.Ok](mux, app, profile, "tp-datetime/ok"); err != nil {
				return nil, err
			}
			children = append(children, timepicker.New(p), datepicker.New(d))
		case "content":
			p.Bind, p.Format, p.Prefix = state.Bind(state.New(id+"-value", selected)), "HH:mm", content.Text("Time")
			p.ClassNames = semantic.ClassNames{"root": "local-picker", "popup": "local-popup", "input": "local-input"}
			p.Styles, p.PopupStyle = semantic.Styles{"popup.root": {"color": "rgb(30, 60, 90)"}}, semantic.Style{"color": "rgb(90, 60, 30)", "z-index": "1357"}
			provider.Direction = config.RTL
			provider.DatePicker = &config.DatePickerConfig{Variant: config.Underlined}
			provider.TimePicker = &config.TimePickerConfig{Config: semantic.Config{Class: "provider-picker", Style: semantic.Style{"letter-spacing": "0.15px"}, ClassNames: semantic.ClassNames{"root": "provider-root", "prefix": "provider-prefix", "input": "provider-input", "suffix": "provider-suffix", "popup": "provider-popup", "popup.content": "provider-content", "popup.item": "provider-item", "popup.footer": "provider-footer", "popup.container": "provider-container"}, Styles: semantic.Styles{"popup.root": {"border": "3px solid rgb(120, 60, 30)"}, "popup.footer": {"font-weight": "500"}}}, Variant: config.Filled, ClearIcon: content.Text("X"), AllowClear: config.InputClearOptions{}}
			changed, err := timepickerAuditEndpoint[input.Change](mux, app, profile, id+"/input")
			if err != nil {
				return nil, err
			}
			renderer, err := timepicker.NewRenderer("/actions/timepicker/content/render", p, timepicker.RendererConfig{Version: "timepicker-audit@1", CellRender: func(_ context.Context, unit value.Value, info timepicker.TimeCellInfo) (content.Node, error) {
				if info.SubType != timepicker.Hour {
					return content.View(info.Origin()), nil
				}
				number, err := unit.Float64()
				if err != nil {
					return content.Node{}, err
				}
				if number != 14 {
					return content.View(info.Origin()), nil
				}
				return content.View(timepickerAuditField("Cell seed", "cell", changed)), nil
			}, RenderExtraFooter: func(context.Context, datepicker.PanelMode) (content.Node, error) {
				return content.View(timepickerAuditField("Footer seed", "footer", changed)), nil
			}})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			children = append(children, renderer.TimePicker())
		case "form-region":
			ref := form.NewRef("timepicker-audit-form", option.Some(timepickerNormalFormValues{Meeting: date.Null()}))
			changed, err := timepickerAuditEndpoint[form.ValuesChange](mux, app, profile, "values")
			if err != nil {
				return nil, err
			}
			finish, err := event.NewEndpoint[form.Submit[timepickerNormalFormValues]]("/events/timepicker/form-region/finish", func(_ context.Context, data form.Submit[timepickerNormalFormValues]) (event.Result, error) {
				if data.Values.Meeting.Kind() != date.KindLocalDateTime || timepickerNormalText(data.Values.Meeting) != "2026-11-12 09:15:00.000" {
					return event.Result{}, fmt.Errorf("timepicker audit: typed submit = %s %s", data.Values.Meeting.Kind(), timepickerNormalText(data.Values.Meeting))
				}
				return event.Result{}, nil
			})
			if err != nil {
				return nil, err
			}
			mux.Handle(finish.Path(), app.EventHandler(finish))
			p.Format, p.NeedConfirm, p.PreserveInvalidOnBlur = "HH:mm:ss", option.Some(false), true
			p.ExtraFooter = content.View(timepickerAuditField("Region seed", "footer", event.Binding[input.Change]{}))
			body := func(revision string) templ.Component {
				f := form.New(form.Props[timepickerNormalFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding(), OnValuesChange: changed}, form.Item(form.ItemProps{Name: form.Path("meeting"), Label: "Meeting time", NormalizeExpr: timepickerAuditNormalize(), HasFeedback: option.Some(true), Rules: []form.Rule{{Type: "date", Required: option.Some(true), Message: "Choose a time"}}}, timepicker.New(p)), button.New(button.Props{ID: id + "-submit", Type: button.Primary, HTMLType: button.Submit}, antgo.Text("Submit form")))
				return element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, element.New("span", element.Props{ID: id + "-revision"}, antgo.Text(revision)), f)
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/timepicker/form-region/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("timepicker-audit-region", body("1"))}}, nil
			}, event.WithRegions("timepicker-audit-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/timepicker/form-region/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("timepicker-audit-region", element.New("div", element.Props{ID: id + "-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("timepicker-audit-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: id + "-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Region")), button.New(button.Props{ID: id + "-remove", OnClick: remove.Binding()}, antgo.Text("Remove Region")), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region("timepicker-audit-region", body("0"))))
		}
		host := element.New("div", element.Props{ID: "timepicker-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "16px", "width": "640px", "max-width": "100%", "min-width": "0"}}, children...)
		scenes = append(scenes, Scenario{ID: "timepicker-" + profile + "-demo", Title: profile, Description: "Native TimePicker " + profile + " audit", Wide: true, Content: config.Provider(provider, host)})
	}
	return scenes, nil
}
