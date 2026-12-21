package watermarkdemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/colorpicker"
	"github.com/haokejie/antgo-ui/components/drawer"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/image"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/watermark"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strconv"
)

func box(p watermark.Props) templ.Component {
	return watermark.New(p, element.New("div", element.Props{Style: semantic.Style{"height": "500px"}}))
}

// Demo: basic
func Basic() templ.Component {
	return box(watermark.Props{Content: "Ant Design"})
}

// Demo: multi-line
func MultiLine() templ.Component {
	return box(watermark.Props{Content: []watermark.Text{{Text: "Ant Design"}, {Text: "Happy Working", Font: watermark.Font{FontSize: 12}}}})
}

// Demo: image
func Image() templ.Component {
	return box(watermark.Props{Height: option.Some(48.0), Width: option.Some(48.0), Image: "/static/home/mark.webp"})
}

// Demo: custom
func Custom(_ *http.ServeMux, _ *antgo.App) (templ.Component, error) {
	color, err := colorpicker.Parse("rgba(0,0,0,0.15)")
	if err != nil {
		return nil, err
	}
	// 控件写入浏览器里的状态，水印直接订阅同一份值。
	values := watermark.Bindings{
		Content:    state.Bind(state.New("wm-content", "Ant Design")),
		Color:      state.Bind(state.New("wm-color", color)),
		FontSize:   state.Bind(state.New("wm-font-size", 16.0)),
		ZIndex:     state.Bind(state.New("wm-z-index", 11.0)),
		Rotate:     state.Bind(state.New("wm-rotate", -22.0)),
		GapX:       state.Bind(state.New("wm-gap-x", new(100.0))),
		GapY:       state.Bind(state.New("wm-gap-y", new(100.0))),
		OffsetLeft: state.Bind(state.New("wm-left", (*float64)(nil))),
		OffsetTop:  state.Bind(state.New("wm-top", (*float64)(nil))),
	}
	preview := watermark.New(watermark.Props{
		ID: "watermark-custom", Bind: values, Style: semantic.Style{"flex": "1 1 300px", "min-width": "0"},
	},
		element.New("p", element.Props{}, antgo.Text("The light-speed iteration of the digital world makes products more complex. However, human consciousness and attention resources are limited.")),
		element.New("p", element.Props{}, antgo.Text("The most important visual elements in the interface design, including layout, colors, illustrations and icons, should fully absorb the laws of nature.")),
		image.New(image.Props{Src: "/static/docs/samples/landscape.svg", Alt: option.Some("Landscape"), Width: "100%", Preview: false, Style: semantic.Style{"position": "relative", "z-index": "10"}}),
	)
	field := func(label string, control templ.Component) templ.Component {
		return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small"}, antgo.Text(label), control)
	}
	scale := func(label string, value state.Binding[float64], min, max float64) templ.Component {
		return field(label, slider.New(slider.Props[float64]{Bind: value, AriaLabelForHandle: label, Min: option.Some(min), Max: option.Some(max)}))
	}
	number := func(label string, value state.Binding[*float64]) templ.Component {
		return inputnumber.New(inputnumber.Props[*float64]{Bind: value, Placeholder: label, Attrs: templ.Attributes{"aria-label": label}, Style: semantic.Style{"width": "100%"}})
	}
	controls := flex.New(flex.Props{Orientation: flex.Vertical, Gap: "large",
		Style: semantic.Style{"flex": "0 1 280px", "border-inline-start": "1px solid var(--ant-color-split)", "padding-inline-start": "16px"},
	},
		field("Content", input.New(input.Props{Bind: values.Content, Placeholder: "Please enter", Attrs: templ.Attributes{"aria-label": "Content"}})),
		field("Color", colorpicker.New(colorpicker.Props{Bind: values.Color, Style: semantic.Style{"align-self": "flex-start"}, Attrs: templ.Attributes{"aria-label": "Color"}})),
		scale("FontSize", values.FontSize, 1, 100), scale("zIndex", values.ZIndex, 0, 100), scale("Rotate", values.Rotate, -180, 180),
		field("Gap", flex.New(flex.Props{Gap: "small"}, number("gapX", values.GapX), number("gapY", values.GapY))),
		field("Offset", flex.New(flex.Props{Gap: "small"}, number("offsetLeft", values.OffsetLeft), number("offsetTop", values.OffsetTop))),
	)
	return flex.New(flex.Props{Gap: "medium", Wrap: true}, preview, controls), nil
}

// Demo: portal
func Portal() templ.Component {
	var controls, panels []templ.Component
	for i, label := range []string{"Show in Modal", "Show in Drawer", "Not Show in Drawer"} {
		open := state.New("watermark-open-"+strconv.Itoa(i), false)
		controls = append(
			controls,
			button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](state.Set(open, true))}, antgo.Text(label)),
		)
		placeholder := flex.New(
			flex.Props{
				Align:   "center",
				Justify: "center",
				Style:   semantic.Style{"height": "300px", "background-color": "rgba(150,150,150,.2)"},
			},
			antgo.Text("A mock height"),
		)
		panel := drawer.New(
			drawer.Props{
				Bind:            state.Bind(open),
				Title:           content.Text("Drawer"),
				DestroyOnHidden: option.Some(true),
				OnClose:         event.Do[drawer.Close](state.Set(open, false)),
			},
			placeholder,
		)
		if i == 0 {
			close := event.Do[event.DOMEvent](state.Set(open, false))
			panel = modal.New(modal.Props{
				Bind:            state.Bind(open),
				Title:           content.Text("Modal"),
				DestroyOnHidden: option.Some(true),
				OnOk:            close,
				OnCancel:        close,
			}, placeholder)
		}
		panels = append(panels, watermark.New(watermark.Props{Content: "Ant Design", Inherit: option.Some(i != 2)}, panel))
	}
	return antgo.Group(flex.New(flex.Props{Gap: "small", Wrap: true}, controls...), antgo.Group(panels...))
}
