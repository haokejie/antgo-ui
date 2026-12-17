package sliderdemo

import (
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

func marks() []slider.Mark {
	return []slider.Mark{
		{Value: 0, Label: content.Text("0°C")},
		{Value: 26, Label: content.Text("26°C")},
		{Value: 37, Label: content.Text("37°C")},
		{
			Value: 100,
			Label: content.View(element.New("strong", element.Props{}, antgo.Text("100°C"))),
			Style: semantic.Style{"color": "#f50"},
		},
	}
}

// Demo: basic
func Basic() templ.Component {
	disabled := state.New("slider-disabled-example", false)
	return column(
		slider.New(slider.Props[float64]{DefaultValue: option.Some(30.0), DisabledWhen: state.Truth(disabled)}),
		slider.New(slider.Props[[]float64]{DefaultValue: option.Some([]float64{20, 50}), Range: true, DisabledWhen: state.Truth(disabled)}),
		row(antgo.Text("Disabled:"), switcher.New(switcher.Props{Size: switcher.Small, Bind: state.Bind(disabled)})),
	)
}

// Demo: input-number
func InputNumber() templ.Component {
	field := func(name string, min, max, step float64) templ.Component {
		value := state.New("slider-"+name, ptr(min))
		return row(
			slider.New(slider.Props[*float64]{Min: option.Some(min), Max: option.Some(max), Step: option.Some(step), Bind: state.Bind(value), Style: semantic.Style{"flex": "1"}}),
			inputnumber.New(inputnumber.Props[*float64]{Min: min, Max: max, Step: step, Bind: state.Bind(value)}),
		)
	}
	return column(field("integer", 1, 20, 1), field("decimal", 0, 1, .01))
}

// Demo: icon-slider
func IconSlider() templ.Component {
	return flex.New(flex.Props{Class: "slider-demo-icons", Align: "center", Gap: "small"},
		frownIcon(),
		slider.New(slider.Props[float64]{Min: option.Some(0.0), Max: option.Some(20.0), Style: semantic.Style{"flex": "1"}}),
		smileIcon(),
	)
}

// Demo: tip-formatter
func TipFormatter() templ.Component {
	percent := expr.Call("concat", expr.String(expr.Value()), expr.Literal("%"))
	return column(
		slider.New(slider.Props[float64]{Tooltip: &slider.TooltipConfig{Formatter: option.Some(percent)}}),
		slider.New(slider.Props[float64]{Tooltip: &slider.TooltipConfig{Formatter: option.Null[expr.Expression]()}}),
	)
}

// Demo: event
func Event() templ.Component {
	value := expr.Get(expr.Values(), expr.Literal("value"))
	pair := expr.Call("concat", expr.Literal("["), expr.Call("join", value, expr.Literal(" ")), expr.Literal("]"))
	return column(
		monitorSlider("slider-single", slider.Props[float64]{DefaultValue: option.Some(30.0)}, expr.String(value)),
		monitorSlider("slider-pair", slider.Props[[]float64]{Range: true, Step: option.Some(10.0), DefaultValue: option.Some([]float64{20, 50})}, pair),
	)
}

func monitorSlider[T any](id string, p slider.Props[T], label expr.Expression) templ.Component {
	show := func(name string) (event.Binding[slider.Change[T]], templ.Component) {
		text := state.New(id+"-"+name, "")
		display := expr.Call("concat", expr.Literal(name+": "), label)
		return event.Do[slider.Change[T]](state.Update(text, display)), antgo.TextBind(state.Bind(text))
	}
	var changing, complete templ.Component
	p.OnChange, changing = show("onChange")
	p.OnChangeComplete, complete = show("onChangeComplete")
	return column(slider.New(p), row(changing, complete))
}

// Demo: mark
func Mark() templ.Component {
	style := semantic.Style{"margin-bottom": "48px"}
	field := func(step option.Value[float64], included bool) templ.Component {
		return slider.New(slider.Props[float64]{Marks: marks(), DefaultValue: option.Some(37.0), Step: step, Included: option.Some(included), Style: style})
	}
	return column(
		antgo.Text("included=true"),
		field(option.Some(1.0), true),
		slider.New(slider.Props[[]float64]{Range: true, Marks: marks(), DefaultValue: option.Some([]float64{26, 37}), Style: style}),
		antgo.Text("included=false"),
		field(option.Some(1.0), false),
		field(option.Some(10.0), true),
		antgo.Text("step=null"),
		field(option.Null[float64](), true),
	)
}

// Demo: vertical
func Vertical() templ.Component {
	style := semantic.Style{"height": "300px", "margin-inline": "32px"}
	return row(
		slider.New(slider.Props[float64]{Orientation: slider.Vertical, DefaultValue: option.Some(30.0), Style: style}),
		slider.New(slider.Props[[]float64]{
			Orientation:  slider.Vertical,
			Range:        true,
			Step:         option.Some(10.0),
			DefaultValue: option.Some([]float64{20, 50}),
			Style:        style,
		}),
		slider.New(slider.Props[[]float64]{
			Orientation:  slider.Vertical,
			Range:        true,
			DefaultValue: option.Some([]float64{26, 37}),
			Marks:        marks(),
			Style:        style,
		}),
	)
}

// Demo: show-tooltip
func ShowTooltip() templ.Component {
	return slider.New(slider.Props[float64]{DefaultValue: option.Some(30.0), Tooltip: &slider.TooltipConfig{Props: tooltip.Props{Open: option.Some(true)}}})
}

// Demo: reverse
func Reverse() templ.Component {
	reversed := state.New("slider-reverse", true)
	single := state.New("slider-reverse-single", 30.0)
	pair := state.New("slider-reverse-pair", []float64{20, 50})
	fields := func(reverse bool) templ.Component {
		return antgo.ShowWhen(state.Is(reversed, reverse), column(
			slider.New(slider.Props[float64]{Bind: state.Bind(single), Reverse: reverse}),
			slider.New(slider.Props[[]float64]{Bind: state.Bind(pair), Range: true, Reverse: reverse}),
		))
	}
	return column(fields(true), fields(false), row(antgo.Text("Reversed:"), switcher.New(switcher.Props{Size: switcher.Small, Bind: state.Bind(reversed)})))
}

// Demo: draggableTrack
func DraggableTrack() templ.Component {
	return slider.New(slider.Props[[]float64]{Range: slider.RangeConfig{DraggableTrack: true}, DefaultValue: option.Some([]float64{20, 50})})
}

// Demo: multiple
func Multiple() templ.Component {
	return slider.New(slider.Props[[]float64]{
		Range:        true,
		DefaultValue: option.Some([]float64{0, 10, 20}),
		Class:        "slider-demo-gradient",
		Styles: semantic.Styles{
			"track":  {"background": "transparent"},
			"tracks": {"background": "linear-gradient(to right,var(--slider-start,#87d068),var(--slider-end,#9fcf7b))"},
		},
	})
}

// Demo: editable
func Editable() templ.Component {
	return slider.New(slider.Props[[]float64]{
		Range: slider.RangeConfig{Editable: true, MinCount: option.Some(1.0), MaxCount: option.Some(5.0)},
		Bind:  state.Bind(state.New("slider-editable", []float64{20, 80})),
	})
}

// Demo: disabled-handle
func DisabledHandle() templ.Component {
	var conditions []state.Condition
	var controls []templ.Component
	for i := 1; i <= 3; i++ {
		disabled := state.New(fmt.Sprintf("slider-disabled-%d", i), false)
		conditions = append(conditions, state.Truth(disabled))
		controls = append(controls, checkbox.New(checkbox.Props{Bind: state.Bind(disabled)}, antgo.Text(fmt.Sprintf("Disabled Handle %d", i))))
	}
	return column(slider.New(slider.Props[[]float64]{ID: "slider-handles-field", Range: true, HandleDisabledWhen: conditions, DefaultValue: option.Some([]float64{20, 50, 80})}), flex.New(flex.Props{Wrap: true, Gap: "small"}, controls...))
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(slider.Props[float64]).Orientation == slider.Vertical {
			return semantic.Slots{Styles: semantic.Styles{
				"root":   {"height": "300px"},
				"track":  {"background-image": "linear-gradient(180deg, #722cc0, #722ed1)"},
				"handle": {"border-color": "#722ed1", "box-shadow": "0 2px 8px #722ed1"},
			}}
		}
		return semantic.Slots{}
	}
	return column(
		slider.New(slider.Props[float64]{
			DefaultValue: option.Some(30.0),
			Style:        width("300px"),
			Styles: semantic.Styles{
				"track":  {"background-image": "linear-gradient(180deg, #91caff, #1677ff)"},
				"handle": {"border-color": "#1677ff", "box-shadow": "0 2px 8px #1677ff"},
			},
		}),
		slider.New(slider.Props[float64]{
			DefaultValue:    option.Some(30.0),
			Orientation:     slider.Vertical,
			Reverse:         true,
			Class:           "slider-demo-vertical",
			ResolveSemantic: resolve,
		}),
	)
}

func smileIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 9v.6m7-.6v.6M8 14q4 5 8 0"/></svg></span>`)
}

func frownIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 9v.6m7-.6v.6M8 17q4-5 8 0"/></svg></span>`)
}

func column(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small"}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"}, items...)
}

func width(size string) semantic.Style { return semantic.Style{"width": size, "max-width": "100%"} }

func ptr[A any](v A) *A { return &v }
