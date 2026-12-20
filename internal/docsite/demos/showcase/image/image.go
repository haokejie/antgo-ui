package imagedemo

import (
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/image"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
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
func Placeholder() templ.Component {
	percent := state.New("image-generation", 0)
	busy := state.New("image-generating", false)
	var frames []templ.Component
	actions := []event.Action{state.Set(percent, 0), state.Set(busy, true)}
	for n := 0; n < 100; n += 20 {
		frame := image.New(image.Props{
			Width: 200, Height: 200,
			Placeholder: image.Placeholder{Progress: &image.Progress{
				Percent: option.Some(float64(n)),
				Render: func(info image.ProgressInfo) content.Node {
					return content.View(stack(info.Origin.Component(), antgo.Text(fmt.Sprintf("Generating %d%%", n))))
				},
			}},
		})
		frames = append(frames, antgo.ShowWhen(state.Is(percent, n), frame))
		if n > 0 {
			actions = append(actions, event.After(time.Duration(n/20)*300*time.Millisecond, state.Set(percent, n)))
		}
	}
	actions = append(actions, event.After(1500*time.Millisecond, state.Set(percent, 100), state.Set(busy, false)))
	photoPreview := image.New(image.Props{Src: photo, Width: 200, Height: 200, Style: semantic.Style{"object-fit": "cover"}})
	generate := button.New(button.Props{
		Type: button.Primary, DisabledWhen: state.Truth(busy), OnClick: event.Do[button.Click](actions...),
	}, antgo.Text("Generate"))
	return row(
		image.New(image.Props{Width: 200, Height: 200, Placeholder: image.Placeholder{Progress: &image.Progress{}}}),
		image.New(image.Props{Width: 200, Height: 200, Placeholder: image.Placeholder{Progress: &image.Progress{Percent: option.Some(65.0)}}}),
		stack(antgo.Group(frames...), antgo.ShowWhen(state.Is(percent, 100), photoPreview), generate),
	)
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
func ControlledPreview() templ.Component {
	open := state.New("image-controlled-open", false)
	step := state.New("image-controlled-step", 0.5)
	value := expr.Call("coalesce", expr.Get(expr.Values(), expr.Literal("value")), expr.Value())
	return antgo.Group(
		row(
			antgo.Text("scaleStep:"),
			inputnumber.New(inputnumber.Props[*float64]{
				Min: 0.1, Max: 5, Step: 0.1, DefaultValue: option.Some(new(0.5)),
				Attrs:    templ.Attributes{"aria-label": "scaleStep"},
				OnChange: event.Do[inputnumber.Change[*float64]](state.Update(step, value)),
			}),
			button.New(button.Props{
				Type: button.Primary, OnClick: event.Do[button.Click](state.Set(open, true)),
			}, antgo.Text("show image preview")),
		),
		image.New(image.Props{
			Src: photo, Alt: option.Some("basic image"), Width: 200,
			Style:   semantic.Style{"display": "none"},
			Preview: image.Preview{Bind: state.Bind(open), BindScaleStep: state.Bind(step)},
		}),
	)
}

// Demo: toolbarRender
func ToolbarRender() templ.Component {
	actions := func(info image.ActionsInfo) content.Node {
		action := func(name string, icon templ.Component) templ.Component {
			return element.HTML("button")(info.Attributes(name), icon)
		}
		return content.View(row(
			action("flipY", icons.SwapOutlined(icons.Props{Rotate: 90})),
			action("flipX", icons.SwapOutlined()),
			action("rotateLeft", icons.RotateLeftOutlined()),
			action("rotateRight", icons.RotateRightOutlined()),
			action("zoomOut", icons.ZoomOutOutlined()),
			action("zoomIn", icons.ZoomInOutlined()),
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
			return content.View(templ.Raw(`<video class="demo-image-video" width="640" controls muted playsinline preload="metadata"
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

func buttonFor(label string, actions ...event.Action) templ.Component {
	return button.New(button.Props{OnClick: event.Do[button.Click](actions...)}, antgo.Text(label))
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Wrap: true, Gap: 16, Align: "center"}, items...)
}
