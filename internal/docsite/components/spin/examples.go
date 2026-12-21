package spindemo

import (
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

// Demo: basic
func Basic() templ.Component {
	return spin.New(spin.Props{})
}

// Demo: size
func Size() templ.Component {
	return flex.New(
		flex.Props{Align: "center", Gap: "medium"},
		spin.New(spin.Props{Size: "small"}),
		spin.New(spin.Props{}),
		spin.New(spin.Props{Size: "large"}),
	)
}

func loading(id string, delay int) templ.Component {
	active := state.New(id, false)
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		spin.New(
			spin.Props{Delay: delay, Bind: state.Bind(active)},
			alert.New(alert.Props{
				Type:        "info",
				Title:       content.Text("Alert message title"),
				Description: content.Text("Further details about the context of this alert."),
			}),
		),
		flex.New(
			flex.Props{Align: "center", Gap: "small"},
			antgo.Text("Loading state"),
			switcher.New(switcher.Props{Bind: state.Bind(active)}),
		),
	)
}

// Demo: nested
func Nested() templ.Component {
	return loading("spin-loading", 0)
}

// Demo: delayAndDebounce
func DelayAndDebounce() templ.Component {
	return loading("spin-delayed", 500)
}

// Demo: tip
func Tip() templ.Component {
	var items []templ.Component
	for _, size := range []spin.Size{"small", "default", "large"} {
		items = append(
			items,
			spin.New(
				spin.Props{Description: content.Text("Loading"), Size: size},
				element.New(
					"div",
					element.Props{Style: semantic.Style{"padding": "50px", "background": "rgba(0,0,0,.05)", "border-radius": "4px"}},
				),
			),
		)
	}
	return flex.New(flex.Props{Wrap: true, Gap: "medium"}, items...)
}

// Demo: custom-indicator
func CustomIndicator() templ.Component {
	var items []templ.Component
	for _, size := range []int{14, 20, 32, 48} {
		items = append(
			items,
			spin.New(spin.Props{
				RenderIndicator: icons.Renderer(icons.LoadingOutlined),
				IndicatorStyle:  semantic.Style{"font-size": fmt.Sprintf("%dpx", size)},
			}),
		)
	}
	return flex.New(flex.Props{Align: "center", Gap: "medium"}, items...)
}

// 浏览器定时器通过标准表单事件写入进度，Spin 直接读取同一份数值。
type loadingState struct {
	Percent float64
	Active  bool
}

func source(id string, initial float64) (form.Ref[loadingState], templ.Component) {
	ref := form.NewRef(id+"-state", option.Some(loadingState{Percent: initial}))
	hidden := form.New(form.Props[loadingState]{Ref: ref, Style: semantic.Style{"display": "none"}},
		form.Item(form.ItemProps{Name: form.Path("Percent")}, form.CustomControl[float64](form.CustomControlProps{
			ID: id + "-percent", Attrs: templ.Attributes{"type": "hidden"},
			GetValueFromEvent: expr.Number(expr.Get(expr.Value(), expr.Literal("value"))),
		})),
		form.Item(form.ItemProps{Name: form.Path("Active")}, form.CustomControl[bool](form.CustomControlProps{
			ID: id + "-active", Attrs: templ.Attributes{"type": "checkbox"}, ValuePropName: "checked",
		})),
	)
	return ref, hidden
}

// Demo: percent
func Percent() templ.Component {
	automatic := state.New("spin-automatic", false)
	render := func(auto bool) templ.Component {
		var items []templ.Component
		ref, hidden := source("spin-cycle", -50)
		if !auto {
			items = append(items, hidden)
		}
		for _, size := range []spin.Size{"small", "default", "large"} {
			p := spin.Props{Size: size, AutoPercent: auto}
			if auto {
				p.Bind = state.Bind(automatic)
			} else {
				p.BindPercent = state.Field[float64](ref.Values(), form.Path("Percent"))
			}
			items = append(items, spin.New(p))
		}
		return flex.New(flex.Props{Wrap: true, Align: "center", Gap: "medium"}, items...)
	}
	return flex.New(flex.Props{Gap: "medium", Align: "center"},
		switcher.New(switcher.Props{CheckedChildren: antgo.Text("Auto"), UncheckedChildren: antgo.Text("Auto"), Bind: state.Bind(automatic)}),
		antgo.ShowWhen(state.Not(automatic), render(false)), antgo.ShowWhen(state.Truth(automatic), render(true)))
}

// Demo: style-class
func StyleClass() templ.Component {
	return flex.New(
		flex.Props{Gap: "medium", Align: "center"},
		spin.New(spin.Props{Styles: semantic.Styles{"root": {"padding": "8px"}, "indicator": {"color": "#00d4ff"}}}),
		spin.New(spin.Props{
			Size: "large",
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{"indicator": {"color": "#722ed1"}}}
			},
		}),
	)
}

// Demo: fullscreen
func Fullscreen() templ.Component {
	ref, hidden := source("spin-fullscreen", 0)
	return antgo.Group(
		hidden,
		button.New(button.Props{ID: "spin-show-fullscreen", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("Active"), true))}, antgo.Text("Show fullscreen")),
		spin.New(spin.Props{
			Bind:        state.Field[bool](ref.Values(), form.Path("Active")),
			BindPercent: state.Field[float64](ref.Values(), form.Path("Percent")),
			Fullscreen:  true,
		}),
	)
}
