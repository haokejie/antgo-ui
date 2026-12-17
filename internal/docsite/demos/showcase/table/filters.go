package tabledemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"strconv"
	"strings"
)

func compare(key string) expr.Expression {
	return expr.Call("subtract", field("record1", key), field("record2", key))
}

func filters() []table.Column[person] {
	cols := columns()
	test := func(key string) expr.Expression {
		return expr.Call("includes", expr.Lower(field("record", key)), expr.Lower(expr.Get(expr.Value(), expr.Literal("value"))))
	}
	cols[0].Filters = []table.Filter{
		{Text: "Joe", Value: "Joe"},
		{Text: "Jim", Value: "Jim"},
		{
			Text:     "Submenu",
			Value:    "Submenu",
			Children: []table.Filter{{Text: "Green", Value: "Green"}, {Text: "Black", Value: "Black"}},
		},
	}
	cols[0].OnFilter = test("name")
	cols[1].Sorter = compare("age")
	cols[2].Filters = []table.Filter{{Text: "London", Value: "London"}, {Text: "New York", Value: "New York"}}
	cols[2].OnFilter = test("address")
	return cols
}

// Demo: head
func Head() templ.Component {
	cols := filters()
	cols[0].Sorter = expr.Call("subtract", expr.Call("length", field("record1", "name")), expr.Call("length", field("record2", "name")))
	cols[0].SortDirections = []table.SortOrder{table.Descend}
	cols[0].ShowSorterTooltip = table.SorterTooltipOptions{Target: "full-header"}
	cols[1].DefaultSortOrder = option.Some(table.Descend)
	return table.New(table.Props[person]{Columns: cols, DataSource: records(), ShowSorterTooltip: table.SorterTooltipOptions{Target: "sorter-icon"}})
}

// Demo: filter-in-tree
func FilterInTree() templ.Component {
	cols := filters()
	cols[0].FilterMode = table.FilterTree
	cols[0].FilterSearch = true
	cols[2].FilterMode = table.FilterTree
	return table.New(table.Props[person]{Columns: cols, DataSource: records()})
}

// Demo: filter-search
func FilterSearch() templ.Component {
	cols := filters()
	cols[0].FilterSearch = true
	cols[2].FilterSearch = expr.Call("includes", expr.Lower(field("record", "text")), expr.Lower(expr.Get(expr.Value(), expr.Literal("input"))))
	return table.New(table.Props[person]{Columns: cols, DataSource: records()})
}

// Demo: multiple-sorter
func MultipleSorter() templ.Component {
	type score struct {
		Key     string `json:"key"`
		Name    string `json:"name"`
		Chinese int    `json:"chinese"`
		Math    int    `json:"math"`
		English int    `json:"english"`
	}
	data := []score{
		{"1", "John Brown", 98, 60, 70},
		{"2", "Jim Green", 98, 66, 89},
		{"3", "Joe Black", 98, 90, 70},
		{"4", "Jim Red", 88, 99, 89},
	}
	cols := []table.Column[score]{{DataIndex: "name", Title: content.Text("Name")}}
	for i, name := range []string{"Chinese", "Math", "English"} {
		key := strings.ToLower(name)
		cols = append(
			cols,
			table.Column[score]{
				DataIndex:    key,
				Title:        content.Text(name + " Score"),
				Sorter:       compare(key),
				SortMultiple: option.Some(float64(3 - i)),
			},
		)
	}
	return table.New(table.Props[score]{DataSource: data, Columns: cols})
}

// Demo: reset-filter
func ResetFilter(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "table-filter-preview"
	ref := table.NewRef("table-reset-filter")
	render := func(order table.SortOrder) templ.Component {
		cols := filters()
		if order != table.NoSort {
			cols[1].DefaultSortOrder = option.Some(order)
		}
		return table.New(table.Props[person]{Ref: ref, DataSource: records(), Columns: cols})
	}
	var actions []templ.Component
	for i, label := range []string{"Sort age", "Clear filters", "Clear filters and sorters"} {
		if i == 1 {
			clear := table.FilterResetOptions{Confirm: option.Some(true), CloseDropdown: option.Some(true)}
			actions = append(actions, buttonFor(label, ref.Filter("name").ClearFilters(clear), ref.Filter("address").ClearFilters(clear)))
			continue
		}
		ep, err := event.NewEndpoint[button.Click](
			"/actions/table/reset/"+strconv.Itoa(i),
			func(context.Context, button.Click) (event.Result, error) {
				order := table.NoSort
				if i == 0 {
					order = table.Descend
				}
				return event.Result{Fragments: []event.Fragment{event.Replace(id, render(order))}}, nil
			},
			event.WithRegions(id),
		)
		if err != nil {
			return nil, err
		}
		mux.Handle(ep.Path(), app.EventHandler(ep))
		actions = append(actions, button.New(button.Props{OnClick: ep.Binding()}, antgo.Text(label)))
	}
	return stack(row(actions...), antgo.Region(id, render(table.NoSort))), nil
}

// Demo: custom-filter-panel
func CustomFilterPanel(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	cols := columns()
	ref := table.NewRef("demo-table-custom-filter")
	for i := range cols {
		key := cols[i].Key
		filter := ref.Filter(key)
		change, err := event.NewEndpoint[input.Change](
			"/actions/table/filter/"+key,
			func(_ context.Context, e input.Change) (event.Result, error) {
				keys := []string{}
				if e.Value != "" {
					keys = append(keys, e.Value)
				}
				return event.Result{Commands: []event.Command{event.Send(filter.SetSelectedKeys(keys))}}, nil
			},
		)
		if err != nil {
			return nil, err
		}
		mux.Handle(change.Path(), app.EventHandler(change))
		cols[i].FilterIcon = content.Text("⌕")
		cols[i].OnFilter = expr.Call(
			"includes",
			expr.Lower(expr.String(field("record", key))),
			expr.Lower(expr.Get(expr.Value(), expr.Literal("value"))),
		)
		cols[i].FilterDropdown = content.View(element.New(
			"div",
			element.Props{Style: semantic.Style{"padding": "8px", "max-width": "300px"}},
			stack(
				input.New(input.Props{Placeholder: "Search " + key, OnChange: change.Binding()}),
				row(
					buttonFor("Search", filter.Confirm()),
					buttonFor("Reset", filter.ClearFilters(table.FilterResetOptions{Confirm: option.Some(true)})),
					buttonFor("Filter", filter.Confirm(table.FilterConfirmOptions{CloseDropdown: option.Some(false)})),
					buttonFor("close", filter.Close()),
				),
			),
		))
	}
	return renderTable(mux, app, "custom-filter", table.Props[person]{Ref: ref, DataSource: records(), Columns: cols})
}

func buttonFor(label string, actions ...event.Action) templ.Component {
	return button.New(button.Props{OnClick: event.Do[button.Click](actions...)}, antgo.Text(label))
}
