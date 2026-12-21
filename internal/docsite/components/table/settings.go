package tabledemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
)

func configure[T any](mux *http.ServeMux, app *antgo.App, id string, initial T, render func(T) templ.Component, fields ...templ.Component) (templ.Component, error) {
	change, err := event.NewEndpoint[form.ValuesChange](
		"/actions/table/settings/"+id,
		func(_ context.Context, e form.ValuesChange) (event.Result, error) {
			var s T
			if err := e.AllValues.Decode(&s); err != nil {
				return event.Result{}, err
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(s))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	controls := form.New(
		form.Props[T]{ID: id + "-fields", InitialValues: option.Some(initial), OnValuesChange: change.Binding()},
		flex.New(flex.Props{Gap: 12, Wrap: true, Align: "center"}, fields...),
	)
	return stack(controls, antgo.Region(id, render(initial))), nil
}

func toggle(name, label string) templ.Component {
	return form.Item(form.ItemProps{Name: form.Path(name), Label: label}, switcher.New(switcher.Props{}))
}

func choice(name, label string, values ...string) templ.Component {
	return form.Item(
		form.ItemProps{Name: form.Path(name), Label: label},
		segmented.New(segmented.Props[string]{Options: segmented.Values(values...)}),
	)
}

func pageEdge(edge string) templ.Component {
	return choice(edge, "Pagination "+edge, edge+"Start", edge+"Center", edge+"End", "none")
}

// Demo: pagination
func Pagination(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type placement struct {
		Top    string `json:"top"`
		Bottom string `json:"bottom"`
	}
	return configure(
		mux,
		app,
		"table-pagination-preview",
		placement{"topStart", "bottomEnd"},
		func(p placement) templ.Component {
			return table.New(table.Props[person]{
				DataSource: people(),
				Columns:    details(),
				Pagination: table.PaginationConfig{Placement: []string{p.Top, p.Bottom}},
			})
		},
		pageEdge("top"),
		pageEdge("bottom"),
	)
}

// Demo: dynamic-settings
func DynamicSettings(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type settings struct {
		Bordered  bool   `json:"bordered"`
		Loading   bool   `json:"loading"`
		Title     bool   `json:"title"`
		Header    bool   `json:"header"`
		Footer    bool   `json:"footer"`
		Expand    bool   `json:"expand"`
		Selection bool   `json:"selection"`
		Fixed     bool   `json:"fixed"`
		Data      bool   `json:"data"`
		Ellipsis  bool   `json:"ellipsis"`
		Size      string `json:"size"`
		Scroll    string `json:"scroll"`
		Layout    string `json:"layout"`
		Top       string `json:"top"`
		Bottom    string `json:"bottom"`
	}
	initial := settings{
		Header:    true,
		Footer:    true,
		Expand:    true,
		Selection: true,
		Data:      true,
		Size:      "Large",
		Scroll:    "Unset",
		Layout:    "Unset",
		Top:       "none",
		Bottom:    "bottomEnd",
	}
	render := func(s settings) templ.Component {
		p := table.Props[person]{
			Columns:    filters(),
			ShowHeader: option.Some(s.Header),
			Bordered:   s.Bordered,
			Loading:    s.Loading,
			Pagination: table.PaginationConfig{Placement: []string{s.Top, s.Bottom}},
		}
		p.Columns = append(
			p.Columns,
			table.Column[person]{
				Key:   "action",
				Title: content.Text("Action"),
				Render: func(context.Context, value.Value, person, int) (content.Node, error) {
					return content.View(row(link("Delete"), link("More"))), nil
				},
			},
		)
		if s.Data {
			p.DataSource = edwards(10)
		}
		if s.Title {
			p.Title = func(context.Context, []person) (content.Node, error) { return content.Text("Here is title"), nil }
		}
		if s.Footer {
			p.Footer = func(context.Context, []person) (content.Node, error) { return content.Text("Here is footer"), nil }
		}
		if s.Expand {
			expand := expandable(false)
			expand.ForceRender = true
			p.Expandable = expand
		}
		if s.Selection {
			p.RowSelection = table.Selection[string]{}
		}
		if s.Fixed || s.Scroll != "Unset" {
			p.Scroll = &table.ScrollConfig{}
		}
		if s.Fixed {
			p.Scroll.Y = 240
		}
		if s.Scroll != "Unset" {
			p.Scroll.X = 1100
		}
		if s.Scroll == "Fixed Columns" {
			p.Columns[0].Fixed = table.FixStart
			p.Columns[3].Fixed = table.FixEnd
		}
		if s.Layout == "Fixed" {
			p.TableLayout = option.Some(table.LayoutFixed)
		}
		if s.Ellipsis {
			for i := range p.Columns {
				p.Columns[i].Ellipsis = true
			}
		}
		switch s.Size {
		case "Small":
			p.Size = config.Small
		case "Medium":
			p.Size = config.Medium
		case "Large":
			p.Size = config.Large
		}
		return table.New(p)
	}
	return configure(
		mux,
		app,
		"table-dynamic-preview",
		initial,
		render,
		toggle("bordered", "Bordered"),
		toggle("loading", "Loading"),
		toggle("title", "Title"),
		toggle("header", "Column Header"),
		toggle("footer", "Footer"),
		toggle("expand", "Expandable"),
		toggle("selection", "Checkbox"),
		toggle("fixed", "Fixed Header"),
		toggle("data", "Has Data"),
		toggle("ellipsis", "Ellipsis"),
		choice("size", "Size", "Large", "Medium", "Small"),
		choice("scroll", "Table Scroll", "Unset", "Scroll", "Fixed Columns"),
		choice("layout", "Table Layout", "Unset", "Fixed"),
		pageEdge("top"),
		pageEdge("bottom"),
	)
}

// Demo: virtual-list
func VirtualList(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type settings struct {
		Bordered bool   `json:"bordered"`
		Fixed    bool   `json:"fixed"`
		Expanded bool   `json:"expanded"`
		Empty    bool   `json:"empty"`
		Count    string `json:"count"`
	}
	type record struct {
		ID        int    `json:"id"`
		FirstName string `json:"firstName"`
		LastName  string `json:"lastName"`
		Age       int    `json:"age"`
		Address1  string `json:"address1"`
		Address2  string `json:"address2"`
		Address3  string `json:"address3"`
	}
	ref := table.NewRef("table-window")
	render := func(s settings) templ.Component {
		count := 0
		if !s.Empty {
			switch s.Count {
			case "Less":
				count = 4
			case "Lot":
				count = 10000
			}
		}
		data := make([]record, count)
		for i := range data {
			data[i] = record{
				i,
				fmt.Sprintf("First_%x", i),
				fmt.Sprintf("Last_%x", i),
				25 + i%10,
				fmt.Sprintf("New York No. %d Lake Park", i),
				fmt.Sprintf("London No. %d Lake Park", i),
				fmt.Sprintf("Sydney No. %d Lake Park", i),
			}
		}
		cols := []table.Column[record]{
			{Title: content.Text("ID"), DataIndex: "id", Width: 100},
			{Title: content.Text("FirstName"), DataIndex: "firstName", Width: 150},
			{Title: content.Text("LastName"), DataIndex: "lastName", Width: 150},
			{Title: content.Text("Age"), DataIndex: "age", Width: 100},
			{Title: content.Text("Address 1"), DataIndex: "address1"},
			{Title: content.Text("Address 2"), DataIndex: "address2"},
			{Title: content.Text("Address 3"), DataIndex: "address3"},
		}
		if s.Fixed {
			cols[0].Fixed = table.FixStart
			cols[1].Fixed = table.FixStart
			cols[6].Fixed = table.FixEnd
			cols[6].Width = 240
		}
		p := table.Props[record]{
			Ref:        ref,
			Columns:    cols,
			DataSource: data,
			RowKey:     "id",
			Bordered:   s.Bordered,
			Virtual:    true,
			Pagination: false,
			Scroll:     &table.ScrollConfig{X: 2000, Y: 400},
		}
		if s.Expanded {
			p.Expandable = table.Expandable[record, int]{
				ColumnWidth:   48,
				ForceRender:   true,
				RowExpandable: expr.Call("equal", expr.Call("remainder", field("record", "id"), expr.Literal(2)), expr.Literal(0)),
				ExpandedRowRender: func(_ context.Context, r record, _ int, _ int, _ bool) (content.Node, error) {
					return content.Text(r.Address1), nil
				},
			}
		}
		if count < 1000 {
			return table.New(p)
		}
		return stack(
			buttonFor("Scroll To index 999", ref.ScrollToRow(table.ScrollToOptions{Index: option.Some(999)})),
			table.New(p),
		)
	}
	initial := settings{Bordered: true, Fixed: true, Count: "Lot"}
	return configure(
		mux,
		app,
		"table-virtual-preview",
		initial,
		render,
		toggle("bordered", "Bordered"),
		toggle("fixed", "Fixed"),
		toggle("expanded", "Expandable"),
		toggle("empty", "Empty"),
		choice("count", "Rows", "None", "Less", "Lot"),
	)
}

// Demo: ajax
func Ajax(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type user struct {
		ID     int    `json:"id"`
		Name   string `json:"name"`
		Gender string `json:"gender"`
		Email  string `json:"email"`
	}
	names := []string{"Olivia Lee", "Liam Walker", "Emma Chen", "Ethan Brown", "Sophia Diaz", "Noah Baker"}
	rows := make([]user, 100)
	for i := range rows {
		rows[i] = user{i, names[i%len(names)], []string{"female", "male"}[i%2], fmt.Sprintf("user.%d@example.com", i)}
	}
	cols := []table.Column[user]{
		{
			DataIndex: "name",
			Title:     content.Text("Name"),
			Sorter:    expr.Call("subtract", expr.Call("length", field("record1", "name")), expr.Call("length", field("record2", "name"))),
			Render: func(_ context.Context, _ value.Value, r user, _ int) (content.Node, error) {
				return content.Text(r.Name), nil
			},
		},
		{
			DataIndex: "gender",
			Title:     content.Text("Gender"),
			Filters:   []table.Filter{{Text: "Male", Value: "male"}, {Text: "Female", Value: "female"}},
			OnFilter:  expr.Call("equal", field("record", "gender"), expr.Get(expr.Value(), expr.Literal("value"))),
		},
		{DataIndex: "email", Title: content.Text("Email")},
	}
	return renderTable(
		mux,
		app,
		"ajax",
		table.Props[user]{
			RowKey:     "id",
			DataSource: rows,
			Columns:    cols,
			Pagination: table.PaginationConfig{DefaultPageSize: option.Some(10.0)},
		},
	)
}
