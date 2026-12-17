package colorpickerdemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/colorpicker"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
)

func color(hex string) colorpicker.Color {
	v, err := colorpicker.Parse(hex)
	if err != nil {
		panic(err)
	}
	return v
}
func presets() []colorpicker.Preset {
	var result []colorpicker.Preset
	for _, group := range []struct {
		name   string
		colors []string
	}{
		{"Primary", []string{"#e6f4ff", "#91caff", "#4096ff", "#1677ff", "#0958d9", "#003eb3"}},
		{"Success", []string{"#f6ffed", "#b7eb8f", "#95de64", "#52c41a", "#389e0d", "#237804"}},
		{"Warning", []string{"#fffbe6", "#ffe58f", "#ffc53d", "#faad14", "#d48806", "#ad6800"}},
		{"Error", []string{"#fff1f0", "#ffa39e", "#ff7875", "#ff4d4f", "#cf1322", "#a8071a"}},
	} {
		p := colorpicker.Preset{Key: group.name, Label: content.Text(group.name)}
		for _, hex := range group.colors {
			p.Colors = append(p.Colors, color(hex))
		}
		result = append(result, p)
	}
	return result
}

// Demo: base
func Base() templ.Component {
	return colorpicker.New(colorpicker.Props{DefaultValue: option.Some(color("#1677ff"))})
}

// Demo: size
func Size() templ.Component {
	sizes := func(text bool) templ.Component {
		var controls []templ.Component
		for _, size := range []config.Size{config.Small, config.Medium, config.Large} {
			controls = append(
				controls,
				colorpicker.New(colorpicker.Props{Size: size, DefaultValue: option.Some(color("#1677ff")), ShowText: text}),
			)
		}
		return column(controls...)
	}
	return row(sizes(false), sizes(true))
}

// Demo: controlled
func Controlled(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	value := state.New("color-controlled", color("#1677ff"))
	preview := state.New("color-preview", color("#1677ff"))
	change, err := event.NewEndpoint[colorpicker.Change]("/actions/color-change", func(_ context.Context, e colorpicker.Change) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(preview, e.Value))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	complete, err := event.NewEndpoint[colorpicker.ChangeComplete]("/actions/color-complete", func(_ context.Context, e colorpicker.ChangeComplete) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(value, e.Value))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(complete.Path(), app.EventHandler(complete))
	return row(
		colorpicker.New(colorpicker.Props{Bind: state.Bind(value), OnChange: change.Binding()}),
		colorpicker.New(colorpicker.Props{Bind: state.Bind(preview), OnChangeComplete: complete.Binding()}),
	), nil
}

// Demo: line-gradient
func LineGradient() templ.Component {
	gradient, err := colorpicker.Gradient([]colorpicker.Stop{{Color: color("rgb(16,142,233)"), Percent: 0}, {Color: color("rgb(135,208,104)"), Percent: 100}})
	if err != nil {
		panic(err)
	}
	return stack(
		colorpicker.New(colorpicker.Props{
			Mode:         []colorpicker.Mode{colorpicker.Single, colorpicker.GradientMode},
			DefaultValue: option.Some(gradient),
			AllowClear:   true,
			ShowText:     true,
		}),
		colorpicker.New(colorpicker.Props{Mode: colorpicker.GradientMode, DefaultValue: option.Some(gradient), ShowText: true}),
	)
}

// Demo: text-render
func TextRender(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	blue := option.Some(color("#1677ff"))
	custom, err := colorpicker.NewRenderer("/queries/color-text", colorpicker.Props{ID: "color-text", DefaultValue: blue, ShowText: true, TextRender: func(_ context.Context, v colorpicker.Color) (content.Node, error) {
		hex, err := v.ToHexString()
		return content.Text("Custom Text (" + hex + ")"), err
	}}, colorpicker.RendererConfig{Version: "hex@1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(custom.Path(), app.EventHandler(custom))
	return stack(
		colorpicker.New(colorpicker.Props{DefaultValue: blue, AllowClear: true, ShowText: true}),
		custom.ColorPicker(),
		colorpicker.New(colorpicker.Props{
			DefaultValue: blue, ShowText: true, Class: "color-demo-disclosure",
			BindOpen: state.Bind(state.New("color-text-open", false)),
		}),
	), nil
}

// Demo: disabled
func Disabled() templ.Component {
	return colorpicker.New(colorpicker.Props{DefaultValue: option.Some(color("#1677ff")), ShowText: true, Disabled: option.Some(true)})
}

// Demo: disabled-alpha
func DisabledAlpha() templ.Component {
	return colorpicker.New(colorpicker.Props{DefaultValue: option.Some(color("#1677ff")), DisabledAlpha: true})
}

// Demo: allowClear
func AllowClear() templ.Component {
	return colorpicker.New(colorpicker.Props{Bind: state.Bind(state.New("clear-color", color("#1677ff"))), AllowClear: true})
}

// Demo: trigger
func Trigger(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	trigger := func(e colorpicker.Change) templ.Component {
		return element.New(
			"span",
			element.Props{Style: semantic.Style{"background-color": e.CSS, "color": "#fff", "padding": "7px 15px", "border-radius": "6px"}},
			antgo.Text("Open"),
		)
	}
	change, err := updateRegion(mux, app, "color-trigger-label", trigger)
	if err != nil {
		return nil, err
	}
	return colorpicker.New(colorpicker.Props{DefaultValue: option.Some(color("#1677ff")), OnChange: change, RenderTrigger: func(attrs templ.Attributes, _ templ.Component) templ.Component {
		return element.HTML("button")(attrs, antgo.Region("color-trigger-label", trigger(colorpicker.Change{CSS: "#1677ff"})))
	}}), nil
}

// Demo: trigger-event
func TriggerEvent() templ.Component {
	return colorpicker.New(colorpicker.Props{DefaultValue: option.Some(color("#1677ff")), Trigger: "hover"})
}

// Demo: format
func Format() templ.Component {
	field := func(format colorpicker.Format) templ.Component {
		return colorpicker.New(colorpicker.Props{DefaultValue: option.Some(color("#1677ff")), DefaultFormat: option.Some(format), ShowText: true})
	}
	return stack(
		row(field(colorpicker.FormatHex), antgo.Text("HEX")),
		row(field(colorpicker.FormatHSB), antgo.Text("HSB")),
		row(field(colorpicker.FormatRGB), antgo.Text("RGB")),
	)
}

// Demo: presets
func Presets() templ.Component {
	return colorpicker.New(colorpicker.Props{DefaultValue: option.Some(color("#1677ff")), Presets: presets()})
}

// Demo: panel-render
func PanelRender() templ.Component {
	horizontal := func(_ context.Context, _ content.Node, parts colorpicker.PanelParts) (content.Node, error) {
		return content.View(flex.New(
			flex.Props{Gap: "medium", Wrap: true, Align: "flex-start"},
			parts.Presets.Component(),
			parts.Picker.Component(),
		)), nil
	}
	custom := func(_ context.Context, origin content.Node, _ colorpicker.PanelParts) (content.Node, error) {
		return content.View(column(element.New("strong", element.Props{}, antgo.Text("Color Picker")), origin.Component())), nil
	}
	return row(
		colorpicker.New(colorpicker.Props{DefaultValue: option.Some(color("#1677ff")), Presets: presets(), PanelRender: horizontal}),
		colorpicker.New(colorpicker.Props{DefaultValue: option.Some(color("#1677ff")), PanelRender: custom}),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(colorpicker.Props).Size == config.Large {
			return semantic.Slots{Styles: semantic.Styles{"popup.root": {"border": "1px solid #722ed1"}}}
		}
		return semantic.Slots{}
	}
	return row(
		antgo.Text("Object"),
		colorpicker.New(colorpicker.Props{
			DefaultValue: option.Some(color("#1677ff")),
			Styles:       semantic.Styles{"popup.root": {"border": "1px solid #fff"}},
		}),
		antgo.Text("Function"),
		colorpicker.New(colorpicker.Props{DefaultValue: option.Some(color("#722ed1")), Size: config.Large, ResolveSemantic: resolve}),
	)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "flex-start"}, items...)
}

func column(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small"}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"}, items...)
}

func updateRegion[E any](mux *http.ServeMux, app *antgo.App, id string, render func(E) templ.Component) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E]("/actions/"+id, func(_ context.Context, e E) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(id, render(e))}}, nil
	}, event.WithRegions(id))
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
