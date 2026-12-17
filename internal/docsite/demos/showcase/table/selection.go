package tabledemo

import (
	"context"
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
	"strings"
)

func field(record, key string) expr.Expression {
	return expr.Get(expr.Get(expr.Value(), expr.Literal(record)), expr.Literal(key))
}

// Demo: row-selection
func RowSelection() templ.Component {
	return selectPreview(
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
func RowSelectionAndOperation() templ.Component {
	selected := state.New("table-operation-selected", []string{})
	disabled := state.New("table-operation-disabled", true)
	label := state.New("table-operation-count", "")
	count := expr.Call("length", expr.Get(expr.Values(), expr.Literal("selectedRowKeys")))
	change := event.Do[table.SelectionChange[string]](
		state.Update(label, expr.Call("concat", expr.Literal("Selected "), expr.String(count), expr.Literal(" items"))),
		state.Update(disabled, expr.Call("equal", count, expr.Literal(0))),
	)
	reset := event.Do[button.Click](state.Set(selected, []string{}), state.Set(disabled, true), state.Set(label, ""))
	return stack(
		row(
			button.New(
				button.Props{Type: button.Primary, DisabledWhen: state.Truth(disabled), OnClick: reset},
				antgo.Text("Reload"),
			),
			antgo.TextBind(state.Bind(label)),
		),
		table.New(table.Props[person]{
			Columns:      columns(),
			DataSource:   edwards(46),
			RowSelection: table.Selection[string]{Bind: state.Bind(selected), OnChange: change},
		}),
	)
}

// Demo: row-selection-custom
func RowSelectionCustom() templ.Component {
	selected := state.New("table-custom-selected", []string{})
	options := []table.SelectionItem[string]{{Action: table.SelectionAll}, {Action: table.SelectionInvert}, {Action: table.SelectionNone}}
	for offset, label := range []string{"Odd", "Even"} {
		keys := expr.Get(expr.Values(), expr.Literal("changeableRowKeys"))
		parity := expr.Call("remainder", expr.Index(), expr.Literal(2))
		choose := expr.Filter(keys, expr.Call("equal", parity, expr.Literal(offset)))
		action := event.Do[table.SelectionMenuSelect[string]](state.Update(selected, choose))
		options = append(
			options,
			table.SelectionItem[string]{Key: label, Text: content.Text("Select " + label + " Row"), OnSelect: action},
		)
	}
	return table.New(table.Props[person]{
		Columns:      columns(),
		DataSource:   edwards(46),
		RowSelection: table.Selection[string]{Bind: state.Bind(selected), Selections: options},
	})
}

// Demo: tree-data
func TreeData() templ.Component {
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
	strict := state.New("table-tree-strict", true)
	preview := func(checked bool) templ.Component {
		return antgo.ShowWhen(state.Is(strict, checked), table.New(table.Props[person]{
			Columns: columns(), DataSource: data,
			RowSelection: table.Selection[string]{CheckStrictly: option.Some(checked)},
		}))
	}
	return stack(row(antgo.Text("CheckStrictly:"), switcher.New(switcher.Props{Bind: state.Bind(strict)})), preview(true), preview(false))
}

func selectPreview(id string, labels []string, render func(string) templ.Component) templ.Component {
	selected := state.New(id, &labels[0])
	var options []radio.GroupOption[string]
	var examples []templ.Component
	for _, label := range labels {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
		examples = append(examples, antgo.ShowWhen(state.Is(selected, &label), render(label)))
	}
	return stack(radio.Group(radio.GroupProps[string]{OptionType: radio.ButtonOption, Bind: state.Bind(selected), Options: options}), antgo.Group(examples...))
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
