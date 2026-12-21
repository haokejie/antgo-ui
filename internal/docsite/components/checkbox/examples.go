package checkboxdemo

import (
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

func highlight(info semantic.Info) semantic.Slots {
	colors := semantic.Styles{
		"icon":  {"border-color": "#faad14"},
		"label": {"color": "var(--ant-color-text-disabled)", "font-weight": "bold"},
	}
	if info.Props.(checkbox.Props).Checked.Or(false) {
		colors["icon"]["background-color"] = "#faad14"
		colors["label"]["color"] = "#faad14"
	}
	return semantic.Slots{ClassNames: semantic.ClassNames{"root": "demo-styled-option"}, Styles: colors}
}

func fruits() []checkbox.GroupOption[string] {
	var options []checkbox.GroupOption[string]
	for i, name := range []string{"Apple", "Pear", "Orange"} {
		options = append(
			options,
			checkbox.GroupOption[string]{Value: name, Label: antgo.Text(name), Class: fmt.Sprintf("demo-checkbox-label-%d", i+1)},
		)
	}
	return options
}

// Demo: basic
func Basic() templ.Component {
	return checkbox.New(checkbox.Props{}, antgo.Text("Checkbox"))
}

// Demo: disabled
func Disabled() templ.Component {
	return stack(
		checkbox.New(checkbox.Props{Disabled: option.Some(true)}),
		checkbox.New(checkbox.Props{Indeterminate: true, Disabled: option.Some(true)}),
		checkbox.New(checkbox.Props{DefaultChecked: option.Some(true), Disabled: option.Some(true)}),
	)
}

// Demo: controller
func Controller() templ.Component {
	checked := state.New("checkbox-controller-checked", true)
	disabled := state.New("checkbox-controller-disabled", false)
	label := func(class, text string) templ.Component {
		return element.New("span", element.Props{Class: class}, antgo.Text(text))
	}
	toggle := func(model state.Ref[bool], on, off templ.Component) templ.Component {
		return button.New(button.Props{Type: button.Primary, Size: button.Small, OnClick: event.Do[button.Click](state.Toggle(model))}, on, off)
	}
	return flex.New(flex.Props{Class: "demo-checkbox-controls", Orientation: flex.Vertical, Gap: 20, Align: "flex-start"},
		checkbox.New(checkbox.Props{Bind: state.Bind(checked), DisabledWhen: state.Truth(disabled)},
			label("demo-checkbox-when-checked", "Checked"), label("demo-checkbox-when-unchecked", "Unchecked"), antgo.Text("-"), label("demo-checkbox-when-disabled", "Disabled"), label("demo-checkbox-when-enabled", "Enabled")),
		row(toggle(checked, label("demo-checkbox-when-checked", "Uncheck"), label("demo-checkbox-when-unchecked", "Check")),
			toggle(disabled, label("demo-checkbox-when-disabled", "Enable"), label("demo-checkbox-when-enabled", "Disable"))),
	)
}

// Demo: group
func Group() templ.Component {
	opts := fruits()
	opts[2].Disabled = option.Some(false)
	return stack(checkbox.Group(checkbox.GroupProps[string]{Options: fruits(), DefaultValue: option.Some([]string{"Apple"})}),
		checkbox.Group(checkbox.GroupProps[string]{Options: fruits(), DefaultValue: option.Some([]string{"Pear"})}),
		checkbox.Group(checkbox.GroupProps[string]{Options: opts, Disabled: option.Some(true), DefaultValue: option.Some([]string{"Apple"})}))
}

// Demo: check-all
func CheckAll() templ.Component {
	choices := []string{"Apple", "Pear", "Orange"}
	selected := state.New("fruit-choices", []string{"Apple", "Orange"})
	checked := state.New("fruit-checked", false)
	partial := state.New("fruit-partial", true)
	all := expr.Get(expr.Values(), expr.Literal("checked"))
	count := expr.Call("length", expr.Get(expr.Values(), expr.Literal("values")))
	full := expr.Call("equal", count, expr.Literal(len(choices)))
	some := expr.Call("and", expr.Boolean(count), expr.Call("not", full))
	return antgo.Group(
		checkbox.New(checkbox.Props{ID: "fruit-select-all", Bind: state.Bind(checked), IndeterminateWhen: state.Truth(partial),
			OnChange: event.Do[checkbox.Change](state.Update(selected, expr.If(all, expr.Literal(choices), expr.Array())), state.Set(partial, false)),
		}, antgo.Text("Check all")),
		divider.New(divider.Props{}),
		checkbox.Group(checkbox.GroupProps[string]{Bind: state.Bind(selected), Options: fruits(),
			OnChange: event.Do[checkbox.GroupChange[string]](state.Update(checked, full), state.Update(partial, some))}),
	)
}

// Demo: layout
func Layout() templ.Component {
	var columns []templ.Component
	for _, name := range []string{"A", "B", "C", "D", "E"} {
		choice := checkbox.Choice(checkbox.GroupOption[string]{Value: name, Label: antgo.Text(name)})
		columns = append(columns, grid.Col(grid.ColProps{Span: 8}, choice))
	}
	return checkbox.Group(checkbox.GroupProps[string]{Style: width("100%")}, grid.Row(grid.RowProps{Style: width("100%")}, columns...))
}

// Demo: style-class
func StyleClass() templ.Component {
	return stack(
		checkbox.New(
			checkbox.Props{Styles: semantic.Styles{"icon": {"border-radius": "6px"}, "label": {"color": "blue"}}},
			antgo.Text("Object styles"),
		),
		checkbox.New(checkbox.Props{ResolveSemantic: highlight, DefaultChecked: option.Some(true)}, antgo.Text("Function styles")),
	)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "flex-start"}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"}, items...)
}

func width(size string) semantic.Style { return semantic.Style{"width": size, "max-width": "100%"} }
