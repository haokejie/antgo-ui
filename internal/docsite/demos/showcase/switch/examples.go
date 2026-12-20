package switcherdemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

// Demo: basic
func Basic() templ.Component {
	return switcher.New(switcher.Props{DefaultChecked: option.Some(true)})
}

// Demo: disabled
func Disabled() templ.Component {
	disabled := state.New("switch-disabled-example", true)
	return stack(
		switcher.New(switcher.Props{DefaultChecked: option.Some(true), DisabledWhen: state.Truth(disabled)}),
		toggle("Toggle disabled", disabled),
	)
}

// Demo: text
func Text() templ.Component {
	pair := func(on, off string) templ.Component {
		return switcher.New(switcher.Props{DefaultChecked: option.Some(true), CheckedChildren: antgo.Text(on), UncheckedChildren: antgo.Text(off)})
	}
	return stack(
		pair("On", "Off"),
		pair("1", "0"),
		switcher.New(switcher.Props{DefaultChecked: option.Some(true), CheckedChildren: icons.CheckOutlined(), UncheckedChildren: icons.CloseOutlined()}),
		switcher.New(switcher.Props{
			DefaultChecked:    option.Some(true),
			CheckedChildren:   row(icons.SmileOutlined(), antgo.Text("Happy")),
			UncheckedChildren: row(icons.FrownOutlined(), antgo.Text("Sad")),
		}),
	)
}

// Demo: size
func Size() templ.Component {
	return stack(
		switcher.New(switcher.Props{DefaultChecked: option.Some(true)}),
		switcher.New(switcher.Props{DefaultChecked: option.Some(true), Size: switcher.Small}),
	)
}

// Demo: loading
func Loading() templ.Component {
	return stack(
		switcher.New(switcher.Props{DefaultChecked: option.Some(true), Loading: true}),
		switcher.New(switcher.Props{Loading: true, Size: switcher.Small}),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	green := func(info semantic.Info) semantic.Slots {
		if info.Props.(switcher.Props).Size == "medium" {
			return semantic.Slots{Styles: semantic.Styles{"root": {"background-color": "#BDE3C3"}}}
		}
		return semantic.Slots{}
	}
	return stack(
		switcher.New(switcher.Props{
			Size:              "small",
			CheckedChildren:   antgo.Text("on"),
			UncheckedChildren: antgo.Text("off"),
			Styles:            semantic.Styles{"root": {"width": "40px", "background-color": "#F5D2D2"}},
		}),
		switcher.New(switcher.Props{
			Size:              "medium",
			CheckedChildren:   antgo.Text("on"),
			UncheckedChildren: antgo.Text("off"),
			ResolveSemantic:   green,
		}),
		switcher.New(switcher.Props{DefaultChecked: option.Some(true), ClassNames: semantic.ClassNames{"root": "demo-thin-switch", "indicator": "demo-switch-round-thumb"}, Styles: semantic.Styles{
			"root":      {"min-width": "32px", "height": "14px", "line-height": "14px", "background-color": "rgba(25,118,210,0.5)"},
			"indicator": {"top": "-3px", "width": "20px", "height": "20px", "border-radius": "50%", "box-shadow": "0 1px 4px #0003"}}}),
	)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "flex-start"}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"}, items...)
}

func toggle(label string, ref state.Ref[bool]) templ.Component {
	return button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](state.Toggle(ref))}, antgo.Text(label))
}
