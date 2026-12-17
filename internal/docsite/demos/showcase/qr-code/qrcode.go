package qrcodedemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/components/qrcode"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"slices"
)

const target = "https://ant.design/"
const icon = "/static/docs/samples/avatar.svg"

// Demo: base
func Base(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "qrcode-text"
	code := func(e input.Change) templ.Component {
		value := e.Value
		if value == "" {
			value = "-"
		}
		return qrcode.New(qrcode.Props{Value: value})
	}
	change, err := update(mux, app, id, code)
	if err != nil {
		return nil, err
	}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Align: "center", Gap: 8},
		antgo.Region(id, code(input.Change{Value: target})),
		input.New(input.Props{DefaultValue: option.Some(target), MaxLength: option.Some(60), Placeholder: "-", OnChange: change}),
	), nil
}

// Demo: icon
func Icon() templ.Component {
	return qrcode.New(qrcode.Props{Value: target, Icon: icon, ErrorLevel: qrcode.H})
}

func states(mux *http.ServeMux, app *antgo.App, id string, render func(qrcode.StatusRenderInfo) content.Node) (templ.Component, error) {
	refresh, err := update(mux, app, id, func(qrcode.Refresh) templ.Component { return qrcode.New(qrcode.Props{Value: target}) })
	if err != nil {
		return nil, err
	}
	example := func(status qrcode.Status) templ.Component {
		return qrcode.New(qrcode.Props{Value: target, Status: status, OnRefresh: refresh, StatusRender: render})
	}
	return row(example(qrcode.Loading), antgo.Region(id, example(qrcode.Expired)), example(qrcode.Scanned)), nil
}

// Demo: status
func Status(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return states(mux, app, "qr-status", nil)
}

// Demo: customStatusRender
func CustomStatusRender(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return states(
		mux,
		app,
		"qr-custom-status",
		func(info qrcode.StatusRenderInfo) content.Node {
			switch info.Status {
			case qrcode.Loading:
				return content.View(stack(spin.New(spin.Props{}), antgo.Text("Loading...")))
			case qrcode.Expired:
				return content.View(stack(
					antgo.Text("⊗ "+info.Locale.Expired),
					info.RefreshButton(button.Props{Type: button.Link}, antgo.Text("↻ "+info.Locale.Refresh)),
				))
			case qrcode.Scanned:
				return content.View(element.New("span", element.Props{Style: semantic.Style{"color": "green"}}, antgo.Text("✓ "+info.Locale.Scanned)))
			}
			return content.Null()
		},
	)
}

// Demo: type
func Type() templ.Component {
	return row(
		qrcode.New(qrcode.Props{Type: qrcode.Canvas, Value: target}),
		qrcode.New(qrcode.Props{Type: qrcode.SVG, Value: target}),
	)
}

// Demo: customSize
func CustomSize(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "qrcode-size"
	render := func(size float64) templ.Component {
		return qrcode.New(qrcode.Props{Size: option.Some(size), Value: target, IconSize: size / 4, Icon: icon})
	}
	change, err := update(
		mux,
		app,
		id,
		func(e inputnumber.Change[*float64]) templ.Component {
			if e.Value == nil {
				return templ.NopComponent
			}
			return render(max(48, min(300, *e.Value)))
		},
	)
	if err != nil {
		return nil, err
	}
	return stack(
		inputnumber.New(inputnumber.Props[*float64]{
			DefaultValue: option.Some(new(160.0)),
			Mode:         inputnumber.Spinner,
			Min:          48,
			Max:          300,
			Step:         10,
			OnChange:     change,
			Attrs:        templ.Attributes{"aria-label": "QR Code size"},
		}),
		antgo.Region(id, render(160)),
	), nil
}

// Demo: customColor
func CustomColor() templ.Component {
	return row(
		qrcode.New(qrcode.Props{Value: target, Color: option.Some("#52c41a")}),
		qrcode.New(qrcode.Props{Value: target, Color: option.Some("#1677ff"), BgColor: option.Some("#f5f5f5")}),
	)
}

// Demo: download
func Download(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "qr-download-preview"
	render := func(kind string) templ.Component {
		return stack(
			qrcode.New(qrcode.Props{Type: qrcode.Type(kind), Value: target, BgColor: option.Some("rgba(255,255,255,0.5)")}),
			button.New(button.Props{Type: button.Primary, Class: "qr-download-button"}, antgo.Text("Download")),
		)
	}
	change, err := update(mux, app, id, render)
	if err != nil {
		return nil, err
	}
	return stack(
		segmented.New(segmented.Props[string]{Options: segmented.Values("canvas", "svg"), OnChange: change}),
		antgo.Region(id, render("canvas")),
	), nil
}

// Demo: errorlevel
func Errorlevel(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return selectPreview(
		mux,
		app,
		"qrcode-error-level",
		[]string{"L", "M", "Q", "H"},
		func(level string) templ.Component {
			return qrcode.New(qrcode.Props{
				Value:      "https://gw.alipayobjects.com/zos/rmsportal/KDpgvguMpGfqaHPjicRK.svg",
				ErrorLevel: qrcode.ErrorLevel(level),
			})
		},
	)
}

// Demo: Popover
func Popover() templ.Component {
	return popover.New(
		popover.Props{Content: content.View(qrcode.New(qrcode.Props{Value: "https://ant.design", Bordered: option.Some(false)}))},
		button.New(button.Props{Type: button.Primary}, antgo.Text("Hover me")),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	border := func(color, bg string) semantic.Styles {
		return semantic.Styles{"root": {"border": "2px solid " + color, "background-color": bg, "border-radius": "8px", "padding": "16px"}}
	}
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(qrcode.Props).Type == qrcode.Canvas {
			return semantic.Slots{Styles: border("#ff4d4f", "rgba(255,77,79,0.1)")}
		}
		return semantic.Slots{}
	}
	return row(
		qrcode.New(qrcode.Props{Value: target, Styles: border("#1890ff", "rgba(24,144,255,0.1)")}),
		qrcode.New(qrcode.Props{Value: target, Type: qrcode.Canvas, Icon: icon, ResolveSemantic: resolve}),
	)
}

func selectPreview(mux *http.ServeMux, app *antgo.App, id string, labels []string, render func(string) templ.Component) (templ.Component, error) {
	var options []radio.GroupOption[string]
	for _, label := range labels {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
	}
	change, err := event.NewEndpoint[radio.GroupChange[string]](
		"/actions/showcase/"+id,
		func(_ context.Context, e radio.GroupChange[string]) (event.Result, error) {
			if e.Value == nil || !slices.Contains(labels, *e.Value) {
				return event.Result{}, errors.New("invalid option")
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(*e.Value))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return stack(
		radio.Group(radio.GroupProps[string]{
			OptionType:   radio.ButtonOption,
			DefaultValue: option.Some(&labels[0]),
			Options:      options,
			OnChange:     change.Binding(),
		}),
		antgo.Region(id, render(labels[0])),
	), nil
}

func update[T any](mux *http.ServeMux, app *antgo.App, id string, render func(T) templ.Component) (event.Binding[T], error) {
	change, err := event.NewEndpoint[T](
		"/actions/showcase/"+id,
		func(_ context.Context, e T) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(e))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return change.Binding(), nil
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Wrap: true, Gap: 16, Align: "center"}, items...)
}
