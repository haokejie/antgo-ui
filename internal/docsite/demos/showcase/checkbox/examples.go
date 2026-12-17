package checkboxdemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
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
	return semantic.Slots{ClassNames: semantic.ClassNames{"root": "styled-option"}, Styles: colors}
}

func fruits() []checkbox.GroupOption[string] {
	var options []checkbox.GroupOption[string]
	for i, name := range []string{"Apple", "Pear", "Orange"} {
		options = append(
			options,
			checkbox.GroupOption[string]{Value: name, Label: antgo.Text(name), Class: fmt.Sprintf("label-%d", i+1)},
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
func Controller(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	checked := state.New("checkbox-controller-value", true)
	disabled := state.New("checkbox-controller-lock", false)
	var choices, locks [2]event.Binding[button.Click]
	buttonFor := func(label string, click event.Binding[button.Click]) templ.Component {
		return button.New(button.Props{Size: button.Small, Type: button.Primary, OnClick: click}, antgo.Text(label))
	}
	checkState := func(on bool) event.Result {
		label, index := "Unchecked", 0
		if on {
			label, index = "Checked", 1
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(checked, on))}, Fragments: []event.Fragment{
			event.Replace("checked-label", antgo.Text(label)), event.Replace("checked-button", buttonFor([]string{"Check", "Uncheck"}[index], choices[index]))}}
	}
	for i := range 2 {
		check, err := event.NewEndpoint[button.Click](
			fmt.Sprintf("/actions/check-%d", i),
			func(context.Context, button.Click) (event.Result, error) { return checkState(i == 0), nil },
			event.WithRegions("checked-label", "checked-button"),
		)
		if err != nil {
			return nil, err
		}
		mux.Handle(check.Path(), app.EventHandler(check))
		choices[i] = check.Binding()
		lock, err := event.NewEndpoint[button.Click](fmt.Sprintf("/actions/lock-%d", i), func(context.Context, button.Click) (event.Result, error) {
			return event.Result{Commands: []event.Command{event.Send(state.Set(disabled, i == 0))}, Fragments: []event.Fragment{
				event.Replace("locked-label", antgo.Text([]string{"Disabled", "Enabled"}[i])), event.Replace("locked-button", buttonFor([]string{"Enable", "Disable"}[i], locks[1-i]))}}, nil
		}, event.WithRegions("locked-label", "locked-button"))
		if err != nil {
			return nil, err
		}
		mux.Handle(lock.Path(), app.EventHandler(lock))
		locks[i] = lock.Binding()
	}
	change, err := event.NewEndpoint[checkbox.Change](
		"/actions/check-controller",
		func(_ context.Context, e checkbox.Change) (event.Result, error) { return checkState(e.Checked), nil },
		event.WithRegions("checked-label", "checked-button"),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return stack(checkbox.New(
		checkbox.Props{Bind: state.Bind(checked), DisabledWhen: state.Truth(disabled), OnChange: change.Binding()},
		antgo.Region("checked-label", antgo.Text("Checked")),
		antgo.Text("-"),
		antgo.Region("locked-label", antgo.Text("Enabled")),
	),
		row(
			antgo.Region("checked-button", buttonFor("Uncheck", choices[1])),
			antgo.Region("locked-button", buttonFor("Disable", locks[0])),
		)), nil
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
func CheckAll(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	choices := []string{"Apple", "Pear", "Orange"}
	selected := state.New("fruit-choices", []string{"Apple", "Orange"})
	var all event.Binding[checkbox.Change]
	header := func(count int) templ.Component {
		return checkbox.New(
			checkbox.Props{Checked: option.Some(count == len(choices)), Indeterminate: count > 0 && count < len(choices), OnChange: all},
			antgo.Text("Check all"),
		)
	}
	endpoint, err := event.NewEndpoint[checkbox.Change]("/actions/fruit-all", func(_ context.Context, e checkbox.Change) (event.Result, error) {
		values := []string{}
		if e.Checked {
			values = choices
		}
		return event.Result{
			Commands:  []event.Command{event.Send(state.Set(selected, values))},
			Fragments: []event.Fragment{event.Replace("fruit-header", header(len(values)))},
		}, nil
	}, event.WithRegions("fruit-header"))
	if err != nil {
		return nil, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	all = endpoint.Binding()
	change, err := updateRegion(
		mux,
		app,
		"fruit-header",
		func(e checkbox.GroupChange[string]) templ.Component { return header(len(e.Values)) },
	)
	if err != nil {
		return nil, err
	}
	return antgo.Group(
		antgo.Region("fruit-header", header(2)),
		divider.New(divider.Props{}),
		checkbox.Group(checkbox.GroupProps[string]{Bind: state.Bind(selected), Options: fruits(), OnChange: change}),
	), nil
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

func updateRegion[E any](mux *http.ServeMux, app *antgo.App, id string, render func(E) templ.Component) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E]("/actions/"+id, func(_ context.Context, e E) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(id, render(e))}}, nil
	}, event.WithRegions(id))
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func width(size string) semantic.Style { return semantic.Style{"width": size, "max-width": "100%"} }
