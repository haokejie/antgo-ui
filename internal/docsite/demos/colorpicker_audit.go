package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/colorpicker"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"

	"github.com/a-h/templ"
)

func colorpickerAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	e, err := event.NewEndpoint[T]("/events/colorpicker/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(e.Path(), app.EventHandler(e))
	return e.Binding(), nil
}

func colorpickerAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string, initial colorpicker.Color) (colorpicker.Props, error) {
	p := colorpicker.Props{ID: id, Key: key.String(id), Class: id + "-root", RootClass: id + "-owner", DefaultValue: option.Some(initial), ShowText: true, AllowClear: true}
	change, err := event.NewEndpoint[colorpicker.Change]("/events/colorpicker/"+profile+"/"+id+"/change", func(_ context.Context, data colorpicker.Change) (event.Result, error) {
		css, err := data.Value.ToCSS()
		if err != nil {
			return event.Result{}, err
		}
		if css != data.CSS {
			return event.Result{}, fmt.Errorf("colorpicker audit: typed Color and CSS differ")
		}
		return event.Result{}, nil
	})
	if err != nil {
		return p, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	p.OnChange = change.Binding()
	p.OnChangeComplete, err = colorpickerAuditEndpoint[colorpicker.ChangeComplete](mux, app, profile, id+"/complete")
	if err != nil {
		return p, err
	}
	p.OnOpenChange, err = colorpickerAuditEndpoint[colorpicker.OpenChange](mux, app, profile, id+"/open")
	if err != nil {
		return p, err
	}
	p.OnFormatChange, err = colorpickerAuditEndpoint[colorpicker.FormatChange](mux, app, profile, id+"/format")
	if err != nil {
		return p, err
	}
	p.OnClear, err = colorpickerAuditEndpoint[colorpicker.Clear](mux, app, profile, id+"/clear")
	return p, err
}

func ColorPickerAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	colors, err := colorpickerDemoColors()
	if err != nil {
		return nil, err
	}
	var scenes []Scenario
	for _, profile := range []string{"basic", "channels", "gradient", "content-form-region"} {
		id := "cp-" + profile
		p, err := colorpickerAuditProps(mux, app, profile, id, colors["blue"])
		if err != nil {
			return nil, err
		}
		provider := config.Props{ID: id + "-provider", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "colorpicker-audit"}}}
		children := []templ.Component{button.New(button.Props{ID: id + "-outside"}, antgo.Text("Outside color picker"))}
		switch profile {
		case "basic":
			provider.ColorPicker = &config.ColorPickerConfig{Config: semantic.Config{Class: "provider-color", Style: semantic.Style{"letter-spacing": "0.15px"}, ClassNames: semantic.ClassNames{"root": "provider-root", "body": "provider-body", "content": "provider-content", "description": "provider-description", "popup.root": "provider-popup", "popup.container": "provider-container"}, Styles: semantic.Styles{"description": {"color": "rgb(30, 60, 90)"}, "popupOverlayInner": {"padding": "10px", "width": "326px"}, "popup.container": {"width": "340px"}}}, Arrow: option.Some(false)}
			p.ResolveSemantic = func(semantic.Info) semantic.Slots {
				return semantic.Slots{ClassNames: semantic.ClassNames{"root": "local-root", "popup.container": "local-container"}, Styles: semantic.Styles{"description": {"color": "rgb(90, 60, 30)"}, "popupOverlayInner": {"width": "330px"}, "popup.container": {"width": "360px"}}}
			}
			controlled, err := colorpickerAuditProps(mux, app, profile, id+"-controlled", colors["blue"])
			if err != nil {
				return nil, err
			}
			controlled.DefaultValue, controlled.Value = option.Value[colorpicker.Color]{}, option.Some(colors["blue"])
			disabled := colorpicker.Props{ID: id + "-disabled", Key: key.String(id + "-disabled"), DefaultValue: option.Some(colors["blue"]), ShowText: true, Disabled: option.Some(true)}
			children = append(children, colorpicker.New(p), colorpicker.New(controlled), colorpicker.New(disabled))
		case "channels":
			p.DefaultValue, p.DefaultFormat = option.Some(colors["alpha"]), option.Some(colorpicker.FormatRGB)
			children = append(children, colorpicker.New(p))
		case "gradient":
			p.DefaultValue, p.Mode, p.Presets = option.Some(colors["gradient"]), []colorpicker.Mode{colorpicker.Single, colorpicker.GradientMode}, colorpickerDemoPresets(colors)
			children = append(children, colorpicker.New(p))
		case "content-form-region":
			p.DefaultValue, p.TextRender, p.PanelRender, p.Presets = option.Value[colorpicker.Color]{}, colorpickerGoText, colorpickerGoPanel, colorpickerDemoPresets(colors)[:1]
			renderer, err := colorpicker.NewRenderer("/actions/colorpicker/content-form-region/render", p, colorpicker.RendererConfig{Version: "colorpicker-audit@1"})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			ref := form.NewRef("colorpicker-audit-form", option.Some(colorpickerFormValues{Accent: colors["blue"]}))
			changed, err := colorpickerAuditEndpoint[form.ValuesChange](mux, app, profile, "values")
			if err != nil {
				return nil, err
			}
			finish, err := event.NewEndpoint[form.Submit[colorpickerFormValues]]("/events/colorpicker/content-form-region/finish", func(_ context.Context, data form.Submit[colorpickerFormValues]) (event.Result, error) {
				text, err := data.Values.Accent.ToHexString()
				if err != nil {
					return event.Result{}, err
				}
				if text != "#ff4d4f" {
					return event.Result{}, fmt.Errorf("colorpicker audit: typed Form color %q", text)
				}
				return event.Result{}, nil
			})
			if err != nil {
				return nil, err
			}
			mux.Handle(finish.Path(), app.EventHandler(finish))
			body := func(revision string) templ.Component {
				actual := form.New(form.Props[colorpickerFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding(), OnValuesChange: changed}, form.Item(form.ItemProps{Name: form.Path("accent"), Label: "Accent color", Preserve: option.Some(false), Rules: []form.Rule{{Required: option.Some(true), Message: "Choose a color"}}}, renderer.ColorPicker()), button.New(button.Props{ID: id + "-submit", Type: button.Primary, HTMLType: button.Submit}, antgo.Text("Submit color")))
				return datepickerNormalColumn(element.New("span", element.Props{ID: id + "-revision"}, antgo.Text(revision)), actual)
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/colorpicker/content-form-region/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("colorpicker-audit-region", body("1"))}}, nil
			}, event.WithRegions("colorpicker-audit-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/colorpicker/content-form-region/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("colorpicker-audit-region", element.New("span", element.Props{ID: id + "-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("colorpicker-audit-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: id + "-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Region")), button.New(button.Props{ID: id + "-remove", OnClick: remove.Binding()}, antgo.Text("Remove Region")), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region("colorpicker-audit-region", body("0"))))
		}
		host := element.New("div", element.Props{ID: "colorpicker-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "16px", "width": "800px", "max-width": "100%", "min-width": "0"}}, children...)
		scenes = append(scenes, Scenario{ID: "colorpicker-" + profile + "-demo", Title: profile, Description: "Native ColorPicker " + profile + " audit", Wide: true, Content: config.Provider(provider, host)})
	}
	return scenes, nil
}
