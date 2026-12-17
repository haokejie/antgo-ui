package flexdemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/image"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

// Demo: basic
func Basic() templ.Component {
	var blocks []templ.Component
	for i := range 4 {
		color := []string{"#1677ffbf", "#1677ff"}[i%2]
		blocks = append(blocks, element.New("div", element.Props{Style: semantic.Style{"width": "25%", "height": "54px", "background-color": color}}))
	}
	direction := "horizontal"
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		radio.Group(radio.GroupProps[string]{ID: "flex-direction", DefaultValue: option.Some(&direction), Options: []radio.GroupOption[string]{
			{Value: "horizontal", Label: antgo.Text("horizontal")}, {Value: "vertical", Label: antgo.Text("vertical")},
		}}),
		flex.New(flex.Props{ID: "flex-basic"}, blocks...))
}

// Demo: align
func Align() templ.Component {
	choices := func(id string, values ...string) templ.Component {
		var options []segmented.Option[string]
		for _, value := range values {
			options = append(options, segmented.Option[string]{Value: value, Label: content.Text(value)})
		}
		return segmented.New(segmented.Props[string]{ID: id, Options: options, Style: semantic.Style{"max-width": "100%", "overflow-x": "auto"}})
	}
	var buttons []templ.Component
	for range 4 {
		buttons = append(buttons, button.New(button.Props{Type: button.Primary}, antgo.Text("Primary")))
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Align: "start", Gap: "medium"},
		antgo.Text("Select justify"), choices("flex-justify", "flex-start", "center", "flex-end", "space-between", "space-around", "space-evenly"),
		antgo.Text("Select align"), choices("flex-items", "flex-start", "center", "flex-end"),
		flex.New(flex.Props{ID: "flex-align", Justify: "flex-start", Align: "flex-start",
			Style: semantic.Style{"width": "100%", "height": "120px", "border-radius": "6px", "border": "1px solid #40a9ff", "overflow-x": "auto"},
		}, buttons...))
}

// Demo: gap
func Gap() templ.Component {

	const id = "flex-gap"
	current := "small"
	var options []radio.GroupOption[string]
	for _, label := range []string{"small", "medium", "large", "customize"} {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		radio.Group(radio.GroupProps[string]{ID: id + "-size", Options: options, DefaultValue: option.Some(&current)}),
		element.New("div", element.Props{ID: id + "-custom", Attrs: templ.Attributes{"hidden": true}},
			slider.New(slider.Props[float64]{AriaLabelForHandle: "Custom gap"})),
		flex.New(flex.Props{ID: id, Gap: "small", Wrap: true},
			button.New(button.Props{Type: button.Primary}, antgo.Text("Primary")),
			button.New(button.Props{}, antgo.Text("Default")),
			button.New(button.Props{Type: button.Dashed}, antgo.Text("Dashed")),
			button.New(button.Props{Type: button.Link}, antgo.Text("Link")),
		))
}

// Demo: wrap
func Wrap() templ.Component {
	var items []templ.Component
	for range 24 {
		items = append(items, button.New(button.Props{Type: button.Primary}, antgo.Text("Button")))
	}
	return flex.New(flex.Props{Wrap: true, Gap: "small"}, items...)
}

// Demo: combination
func Combination() templ.Component {
	return card.New(
		card.Props{
			Hoverable: true,
			Style:     semantic.Style{"width": "620px", "max-width": "100%"},
			Styles:    semantic.Styles{"body": {"padding": "0", "overflow": "hidden"}},
		},
		flex.New(
			flex.Props{Justify: "space-between", Wrap: true},
			image.New(image.Props{
				Src:       "/static/home/mark.webp",
				Alt:       option.Some("avatar"),
				Width:     273,
				Draggable: option.Some(false),
				Preview:   false,
			}),
			flex.New(
				flex.Props{
					Orientation: flex.Vertical,
					Align:       "flex-end",
					Justify:     "space-between",
					Style:       semantic.Style{"padding": "32px", "flex": "1 1 240px"},
				},
				typography.Title(
					typography.TitleProps{Level: option.Some(3.0)},
					antgo.Text("“antd is an enterprise-class UI design language and React UI library.”"),
				),
				button.New(button.Props{Type: button.Primary, Href: "https://ant.design", Target: "_blank"}, antgo.Text("Get Started")),
			),
		),
	)
}
