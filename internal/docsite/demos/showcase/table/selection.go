package tabledemo

import (
	"context"
	"errors"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"slices"
	"strings"
)

func field(record, key string) expr.Expression {
	return expr.Get(expr.Get(expr.Value(), expr.Literal(record)), expr.Literal(key))
}

// Demo: row-selection
func RowSelection(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return selectPreview(
		mux,
		app,
		"table-selection-type",
		[]string{"Checkbox", "Radio"},
		func(kind string) templ.Component {
			data := append(people(), person{Key: "4", Name: "Disabled User", Age: 99, Address: "Sydney No. 1 Lake Park"})
			disabled := expr.Call("equal", field("record", "name"), expr.Literal("Disabled User"))
			return table.New(table.Props[person]{
				DataSource:   data,
				Columns:      columns(),
				RowSelection: table.Selection[string]{Type: table.SelectionType(strings.ToLower(kind)), Disabled: disabled},
			})
		},
	)
}

// Demo: row-selection-and-operation
func RowSelectionAndOperation(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	selected := state.New("table-operation-selected", []string{})
	disabled := state.New("table-operation-disabled", true)
	const id = "table-operation-count"
	change, err := event.NewEndpoint[table.SelectionChange[string]](
		"/actions/table/selection",
		func(_ context.Context, e table.SelectionChange[string]) (event.Result, error) {
			n := len(e.SelectedRowKeys)
			return event.Result{
				Fragments: []event.Fragment{event.Replace(id, antgo.Text(fmt.Sprintf("Selected %d items", n)))},
				Commands:  []event.Command{event.Send(state.Set(disabled, n == 0))},
			}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	reset, err := event.NewEndpoint[button.Click](
		"/actions/table/reload",
		func(context.Context, button.Click) (event.Result, error) {
			return event.Result{
				Fragments: []event.Fragment{event.Replace(id, antgo.Text(""))},
				Commands:  []event.Command{event.Send(state.Set(selected, []string{})), event.Send(state.Set(disabled, true))},
			}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(reset.Path(), app.EventHandler(reset))
	return stack(
		row(
			button.New(
				button.Props{Type: button.Primary, DisabledWhen: state.Truth(disabled), OnClick: reset.Binding()},
				antgo.Text("Reload"),
			),
			antgo.Region(id, antgo.Text("")),
		),
		table.New(table.Props[person]{
			Columns:      columns(),
			DataSource:   edwards(46),
			RowSelection: table.Selection[string]{Bind: state.Bind(selected), OnChange: change.Binding()},
		}),
	), nil
}

// Demo: row-selection-custom
func RowSelectionCustom(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	selected := state.New("table-custom-selected", []string{})
	options := []table.SelectionItem[string]{{Action: table.SelectionAll}, {Action: table.SelectionInvert}, {Action: table.SelectionNone}}
	for offset, label := range []string{"Odd", "Even"} {
		ep, err := event.NewEndpoint[table.SelectionMenuSelect[string]](
			"/actions/table/select-"+strings.ToLower(label),
			func(_ context.Context, e table.SelectionMenuSelect[string]) (event.Result, error) {
				keys := []string{}
				for i, k := range e.ChangeableRowKeys {
					if i%2 == offset {
						keys = append(keys, k)
					}
				}
				return event.Result{Commands: []event.Command{event.Send(state.Set(selected, keys))}}, nil
			},
		)
		if err != nil {
			return nil, err
		}
		mux.Handle(ep.Path(), app.EventHandler(ep))
		options = append(
			options,
			table.SelectionItem[string]{Key: label, Text: content.Text("Select " + label + " Row"), OnSelect: ep.Binding()},
		)
	}
	return table.New(table.Props[person]{
		Columns:      columns(),
		DataSource:   edwards(46),
		RowSelection: table.Selection[string]{Bind: state.Bind(selected), Selections: options},
	}), nil
}

// Demo: tree-data
func TreeData(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	node := func(key, name string, age int, city string, n int, children ...person) person {
		return person{Key: key, Name: name, Age: age, Address: fmt.Sprintf("%s No. %d Lake Park", city, n), Children: children}
	}
	data := []person{
		node(
			"1",
			"John Brown sr.",
			60,
			"New York",
			1,
			node("11", "John Brown", 42, "New York", 2),
			node("12", "John Brown jr.", 30, "New York", 3, node("121", "Jimmy Brown", 16, "New York", 3)),
			node(
				"13",
				"Jim Green sr.",
				72,
				"London",
				1,
				node(
					"131",
					"Jim Green",
					42,
					"London",
					2,
					node("1311", "Jim Green jr.", 25, "London", 3),
					node("1312", "Jimmy Green sr.", 18, "London", 4),
				),
			),
		),
		node("2", "Joe Black", 32, "Sydney", 1),
	}
	const id = "table-tree-preview"
	render := func(e switcher.Change) templ.Component {
		return table.New(table.Props[person]{
			Columns:      columns(),
			DataSource:   data,
			RowSelection: table.Selection[string]{CheckStrictly: option.Some(e.Checked)},
		})
	}
	change, err := update(mux, app, id, render)
	if err != nil {
		return nil, err
	}
	return stack(
		row(
			antgo.Text("CheckStrictly:"),
			switcher.New(switcher.Props{DefaultChecked: option.Some(true), OnChange: change}),
		),
		antgo.Region(id, render(switcher.Change{Checked: true})),
	), nil
}

func selectPreview(mux *http.ServeMux, app *antgo.App, id string, labels []string, render func(string) templ.Component) (templ.Component, error) {
	var options []radio.GroupOption[string]
	for _, label := range labels {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
	}
	change, err := event.NewEndpoint[radio.GroupChange[string]](
		"/actions/showcase/"+id,
		func(_ context.Context, e radio.GroupChange[string]) (event.Result, error) {
			if e.Value == nil || !slices.Contains(labels, *e.Value) {
				return event.Result{}, errors.New("invalid option")
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(*e.Value))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return stack(
		radio.Group(radio.GroupProps[string]{
			OptionType:   radio.ButtonOption,
			DefaultValue: option.Some(&labels[0]),
			Options:      options,
			OnChange:     change.Binding(),
		}),
		antgo.Region(id, render(labels[0])),
	), nil
}

func update[T any](mux *http.ServeMux, app *antgo.App, id string, render func(T) templ.Component) (event.Binding[T], error) {
	change, err := event.NewEndpoint[T](
		"/actions/showcase/"+id,
		func(_ context.Context, e T) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(e))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return change.Binding(), nil
}
