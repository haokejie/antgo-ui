package imagedemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/image"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/statistic"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strconv"
	"time"
)

const photo = "/static/docs/samples/landscape.svg"
const cover = "/static/card-cover.svg"
const scenery = "/upload-samples/scenery.png"

// Demo: basic
func Basic() templ.Component {
	return image.New(image.Props{Src: photo, Width: 200, Alt: option.Some("basic")})
}

// Demo: placeholder
func Placeholder(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "image-generation"
	var start event.Binding[button.Click]
	generate := func(loading bool) templ.Component {
		return button.New(button.Props{Type: button.Primary, Disabled: option.Some(loading), OnClick: start}, antgo.Text("Generate"))
	}
	frame := func(percent float64) templ.Component {
		return image.New(image.Props{
			Width:  200,
			Height: 200,
			Placeholder: image.Placeholder{Progress: &image.Progress{
				Percent: option.Some(percent),
				Render: func(info image.ProgressInfo) content.Node {
					return content.View(stack(info.Origin.Component(), antgo.Text(fmt.Sprintf("Generating %.0f%%", percent))))
				},
			}},
		})
	}
	var next event.Binding[struct{}]
	step := func(percent int, done event.Binding[struct{}]) templ.Component {
		timer := statistic.Timer(statistic.TimerProps{
			Props:    statistic.Props{Value: time.Now().Add(300 * time.Millisecond).UnixMilli(), Style: semantic.Style{"display": "none"}},
			Type:     statistic.CountDown,
			OnFinish: done,
		})
		return stack(frame(float64(percent)), generate(true), timer)
	}
	for percent := 100; percent > 0; percent -= 20 {
		done := next
		tick, err := event.NewEndpoint[struct{}](
			"/actions/image/generate/"+strconv.Itoa(percent),
			func(context.Context, struct{}) (event.Result, error) {
				var preview templ.Component
				if percent == 100 {
					preview = stack(
						image.New(image.Props{Src: photo, Width: 200, Height: 200, Style: semantic.Style{"object-fit": "cover"}}),
						generate(false),
					)
				} else {
					preview = step(percent, done)
				}
				return event.Result{Fragments: []event.Fragment{event.Replace(id, preview)}}, nil
			},
			event.WithRegions(id),
		)
		if err != nil {
			return nil, err
		}
		mux.Handle(tick.Path(), app.EventHandler(tick))
		next = tick.Binding()
	}
	click, err := update(mux, app, id, func(button.Click) templ.Component { return step(0, next) })
	if err != nil {
		return nil, err
	}
	start = click
	return row(
		image.New(image.Props{Width: 200, Height: 200, Placeholder: image.Placeholder{Progress: &image.Progress{}}}),
		image.New(image.Props{Width: 200, Height: 200, Placeholder: image.Placeholder{Progress: &image.Progress{Percent: option.Some(65.0)}}}),
		antgo.Region(id, stack(frame(0), generate(false))),
	), nil
}

// Demo: fallback
func Fallback() templ.Component {
	return image.New(image.Props{
		Src:      "/fixtures/image-audit/missing.svg",
		Alt:      option.Some("basic image"),
		Width:    200,
		Height:   200,
		Fallback: option.Some("/static/empty-illustration.svg"),
	})
}

// Demo: preview-group
func PreviewGroup() templ.Component {
	return image.PreviewGroup(
		image.GroupProps{},
		row(
			image.New(image.Props{Src: photo, Alt: option.Some("svg image"), Width: 200}),
			image.New(image.Props{Src: scenery, Alt: option.Some("png image"), Width: 200}),
		),
	)
}

// Demo: preview-group-visible
func PreviewGroupVisible() templ.Component {
	return image.PreviewGroup(
		image.GroupProps{Items: image.Sources(photo, scenery, cover)},
		image.New(image.Props{Src: photo, Alt: option.Some("preview group"), Width: 200}),
	)
}

// Demo: previewSrc
func PreviewSrc() templ.Component {
	return image.New(image.Props{
		Src:     photo,
		Alt:     option.Some("basic image"),
		Width:   200,
		Style:   semantic.Style{"filter": "blur(4px)"},
		Preview: image.Preview{Src: option.Some(photo)},
	})
}

// Demo: controlled-preview
func ControlledPreview(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "image-scale"
	open := state.New("image-controlled-open", false)
	preview := func(step float64) templ.Component {
		return image.New(image.Props{
			Src:     photo,
			Alt:     option.Some("basic image"),
			Width:   200,
			Style:   semantic.Style{"display": "none"},
			Preview: image.Preview{Bind: state.Bind(open), ScaleStep: option.Some(step)},
		})
	}
	change, err := update(
		mux,
		app,
		id,
		func(e inputnumber.Change[*float64]) templ.Component {
			if e.Value == nil {
				return templ.NopComponent
			}
			return preview(max(0.1, min(5, *e.Value)))
		},
	)
	if err != nil {
		return nil, err
	}
	return antgo.Group(
		row(
			antgo.Text("scaleStep:"),
			inputnumber.New(inputnumber.Props[*float64]{Min: 0.1, Max: 5, Step: 0.1, DefaultValue: option.Some(new(0.5)), OnChange: change}),
			button.New(
				button.Props{Type: button.Primary, OnClick: event.Do[button.Click](state.Set(open, true))},
				antgo.Text("show image preview"),
			),
		),
		antgo.Region(id, preview(0.5)),
	), nil
}

// Demo: toolbarRender
func ToolbarRender() templ.Component {
	actions := func(info image.ActionsInfo) content.Node {
		action := func(name, label string) templ.Component {
			return element.HTML("button")(info.Attributes(name), antgo.Text(label))
		}
		return content.View(row(
			action("flipY", "↕"),
			action("flipX", "↔"),
			action("rotateLeft", "↶"),
			action("rotateRight", "↷"),
			action("zoomOut", "−"),
			action("zoomIn", "+"),
			element.New(
				"a",
				element.Props{Attrs: templ.Attributes{"href": photo, "download": "landscape.svg"}},
				antgo.Text("Download"),
			),
		))
	}
	return image.New(image.Props{Src: photo, Width: 200, Alt: option.Some("custom toolbar"), Preview: image.Preview{ActionsRender: actions}})
}

// Demo: imageRender
func ImageRender() templ.Component {
	preview := image.Preview{
		ImageRender: func(image.RenderInfo) content.Node {
			return content.View(templ.Raw(`<video class="image-demo-video" width="640" controls muted playsinline preload="metadata"
    aria-label="山间日出" poster="/static/docs/samples/landscape.svg">
    <source src="/static/docs/samples/dawn.webm" type="video/webm">
</video>`))
		},
		ActionsRender: func(image.ActionsInfo) content.Node { return content.Null() },
	}
	return image.New(image.Props{Src: photo, Width: 200, Alt: option.Some("basic image"), Preview: preview})
}

// Demo: mask
func Mask() templ.Component {
	sample := func(src, label string, mask any) templ.Component {
		return image.New(image.Props{
			Src:     src,
			Alt:     option.Some(label + " preview"),
			Width:   100,
			Preview: image.Preview{Mask: mask, Cover: content.Text(label)},
		})
	}
	return row(
		sample(photo, "blur", image.Mask{Blur: option.Some(true)}),
		sample(scenery, "Dimmed mask", nil),
		sample(cover, "No mask", false),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	p := image.Props{
		Src:    photo,
		Width:  160,
		Alt:    option.Some("Example image"),
		Styles: semantic.Styles{"root": {"padding": "4px", "border-radius": "8px", "overflow": "hidden"}, "image": {"border-radius": "4px"}},
	}
	first := image.New(p)
	p.Preview = image.Preview{Open: option.Some(false)}
	p.ResolveSemantic = func(info semantic.Info) semantic.Slots {
		if info.Props.(image.Props).Preview != nil {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border": "2px solid #A594F9"}, "image": {"filter": "grayscale(50%)"}}}
		}
		return semantic.Slots{}
	}
	return row(first, image.New(p))
}

// Demo: nested
func Nested() templ.Component {
	layer := func(label string, child templ.Component) templ.Component {
		open := state.New("image-layer-"+label, false)
		close := event.Do[event.DOMEvent](state.Set(open, false))
		return antgo.Group(
			buttonFor(label, state.Set(open, true)),
			modal.New(modal.Props{Bind: state.Bind(open), OnOk: close, OnCancel: close}, child),
		)
	}
	images := antgo.Group(
		image.New(image.Props{Src: cover, Alt: option.Some("svg image"), Width: 200}),
		divider.New(divider.Props{}),
		PreviewGroup(),
	)
	return layer("showModal", layer("test2", layer("test3", images)))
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

func buttonFor(label string, actions ...event.Action) templ.Component {
	return button.New(button.Props{OnClick: event.Do[button.Click](actions...)}, antgo.Text(label))
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Wrap: true, Gap: 16, Align: "center"}, items...)
}
