package timepickerdemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/timepicker"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"strings"
)

func clock(hour, minute, second int) date.Value {
	v, err := date.Local(date.Civil{Year: 2025, Month: 1, Day: 1, Hour: hour, Minute: minute, Second: second})
	if err != nil {
		panic(err)
	}
	return v
}

// Demo: basic
func Basic() templ.Component {
	return timepicker.New(timepicker.Props{DefaultOpenValue: clock(0, 0, 0)})
}

// Demo: value
func Value() templ.Component {
	return timepicker.New(timepicker.Props{Bind: state.Bind(state.New("picked-time", date.Null()))})
}

// Demo: size
func Size() templ.Component {
	value := clock(12, 8, 23)
	return row(
		timepicker.New(timepicker.Props{Size: config.Large, DefaultValue: value}),
		timepicker.New(timepicker.Props{DefaultValue: value}),
		timepicker.New(timepicker.Props{Size: config.Small, DefaultValue: value}),
	)
}

// Demo: need-confirm
func NeedConfirm() templ.Component {
	return timepicker.New(timepicker.Props{NeedConfirm: option.Some(true)})
}

// Demo: disabled
func Disabled() templ.Component {
	return timepicker.New(timepicker.Props{DefaultValue: clock(12, 8, 23), Disabled: option.Some(true)})
}

// Demo: hide-column
func HideColumn() templ.Component {
	return timepicker.New(timepicker.Props{DefaultValue: clock(12, 8, 0), Format: "HH:mm"})
}

// Demo: interval-options
func IntervalOptions() templ.Component {
	return timepicker.New(timepicker.Props{MinuteStep: option.Some(15), SecondStep: option.Some(10), HourStep: option.Some(1)})
}

// Demo: addon
func Addon() templ.Component {
	open := state.New("time-addon-open", false)
	ok := button.New(
		button.Props{Size: button.Small, Type: button.Primary, OnClick: event.Do[button.Click](state.Set(open, false))},
		antgo.Text("OK"),
	)
	return timepicker.New(timepicker.Props{BindOpen: state.Bind(open), ExtraFooter: content.View(ok)})
}

// Demo: 12hours
func Clock12hours() templ.Component {
	return row(
		timepicker.New(timepicker.Props{Use12Hours: option.Some(true)}),
		timepicker.New(timepicker.Props{Use12Hours: option.Some(true), Format: "h:mm:ss A"}),
		timepicker.New(timepicker.Props{Use12Hours: option.Some(true), Format: "h:mm a"}),
	)
}

// Demo: change-on-scroll
func ChangeOnScroll() templ.Component {
	return timepicker.New(timepicker.Props{ChangeOnScroll: true, NeedConfirm: option.Some(false)})
}

// Demo: range-picker
func RangePicker() templ.Component {
	value := clock(12, 8, 23)
	return timepicker.Range(timepicker.RangeProps{DefaultValue: option.Some(&timepicker.RangeValue{value, value}), Format: "HH:mm:ss"})
}

// Demo: variant
func Variant() templ.Component {
	pair := func(name string) templ.Component {
		v := config.Variant(strings.ToLower(name))
		return row(
			timepicker.New(timepicker.Props{Placeholder: name, Variant: v}),
			timepicker.Range(timepicker.RangeProps{Placeholder: option.Some([2]string{name + " Start", name + " End"}), Variant: v}),
		)
	}
	return column(pair("Outlined"), pair("Filled"), pair("Borderless"), pair("Underlined"))
}

// Demo: status
func Status() templ.Component {
	return stack(
		timepicker.New(timepicker.Props{Status: "error"}),
		timepicker.New(timepicker.Props{Status: "warning"}),
		timepicker.Range(timepicker.RangeProps{Status: "error"}),
		timepicker.Range(timepicker.RangeProps{Status: "warning"}),
	)
}

// Demo: suffix
func Suffix() templ.Component {
	return stack(
		timepicker.New(timepicker.Props{Suffix: content.View(smileIcon())}),
		timepicker.New(timepicker.Props{Prefix: content.View(smileIcon())}),
		timepicker.Range(timepicker.RangeProps{Prefix: content.View(smileIcon())}),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(timepicker.Props).Size == config.Large {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border-color": "#722ed1", "background-color": "rgba(250,250,250,0.5)"}}}
		}
		return semantic.Slots{}
	}
	return stack(
		timepicker.New(timepicker.Props{
			Placeholder: "Object",
			Style:       width("200px"),
			Styles:      semantic.Styles{"root": {"border": "1px solid #1677ff", "border-radius": "8px"}},
		}),
		timepicker.New(timepicker.Props{Placeholder: "Function", Size: config.Large, Style: width("200px"), ResolveSemantic: resolve}),
	)
}

func smileIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 9v.6m7-.6v.6M8 14q4 5 8 0"/></svg></span>`)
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

func width(size string) semantic.Style { return semantic.Style{"width": size, "max-width": "100%"} }
