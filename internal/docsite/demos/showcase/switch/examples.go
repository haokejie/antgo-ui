package switcherdemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/event"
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
		switcher.New(switcher.Props{DefaultChecked: option.Some(true), CheckedChildren: checkIcon(), UncheckedChildren: closeIcon()}),
		switcher.New(switcher.Props{
			DefaultChecked:    option.Some(true),
			CheckedChildren:   row(smileIcon(), antgo.Text("Happy")),
			UncheckedChildren: row(frownIcon(), antgo.Text("Sad")),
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
		switcher.New(switcher.Props{DefaultChecked: option.Some(true), ClassNames: semantic.ClassNames{"root": "thin-switch", "indicator": "round-thumb"}, Styles: semantic.Styles{
			"root":      {"min-width": "32px", "height": "14px", "line-height": "14px", "background-color": "rgba(25,118,210,0.5)"},
			"indicator": {"top": "-3px", "width": "20px", "height": "20px", "border-radius": "50%", "box-shadow": "0 1px 4px #0003"}}}),
	)
}

func smileIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 9v.6m7-.6v.6M8 14q4 5 8 0"/></svg></span>`)
}

func frownIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 9v.6m7-.6v.6M8 17q4-5 8 0"/></svg></span>`)
}

func checkIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12l6 6L21 5"/></svg></span>`)
}

func closeIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5l14 14M19 5 5 19"/></svg></span>`)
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
