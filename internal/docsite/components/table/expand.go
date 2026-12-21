package tabledemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
	"slices"
	"strconv"
	"strings"
)

func description(r person) string {
	return fmt.Sprintf("My name is %s, I am %d years old, living in %s.", r.Name, r.Age, r.Address)
}

func expandable(all bool) table.Expandable[person, string] {
	return table.Expandable[person, string]{
		ShowExpandAll: all,
		RowExpandable: expr.Call("not", expr.Call("equal", field("record", "name"), expr.Literal("Not Expandable"))),
		ExpandedRowRender: func(_ context.Context, r person, _ int, _ int, _ bool) (content.Node, error) {
			return content.Text(description(r)), nil
		},
	}
}

func expandableData() []person {
	return slices.Insert(people(), 2, person{Key: "4", Name: "Not Expandable", Age: 29, Address: "Jiangsu No. 1 Lake Park"})
}

// Demo: expand
func Expand(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	action := table.Column[person]{
		Title: content.Text("Action"),
		Key:   "action",
		Render: func(context.Context, value.Value, person, int) (content.Node, error) {
			return content.View(link("Delete")), nil
		},
	}
	return renderTable(
		mux,
		app,
		"expand",
		table.Props[person]{DataSource: expandableData(), Columns: append(columns(), action), Expandable: expandable(false)},
	)
}

// Demo: expand-all
func ExpandAll(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return renderTable(
		mux,
		app,
		"expand-all",
		table.Props[person]{DataSource: expandableData(), Columns: columns(), Expandable: expandable(true)},
	)
}

// Demo: order-column
func OrderColumn(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return renderTable(
		mux,
		app,
		"expand-select",
		table.Props[person]{
			Class:        "demo-table-ordered",
			DataSource:   people(),
			Columns:      columns(),
			RowSelection: table.Selection[string]{},
			Expandable:   expandable(false),
		},
	)
}

// Demo: nested-table
func NestedTable(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type release struct {
		Key      string `json:"key"`
		Name     string `json:"name"`
		Platform string `json:"platform"`
		Version  string `json:"version"`
		Upgraded int    `json:"upgraded"`
		Creator  string `json:"creator"`
		Date     string `json:"date"`
	}
	data := make([]release, 3)
	for i := range data {
		data[i] = release{strconv.Itoa(i), "Screen", "iOS", "10.3.4.5654", 500, "Jack", "2014-12-24 23:12:00"}
	}
	inner := func(_ context.Context, _ release, _ int, _ int, _ bool) (content.Node, error) {
		rows := slices.Clone(data)
		for i := range rows {
			rows[i].Name = "This is production name"
			rows[i].Upgraded = 56
		}
		cols := []table.Column[release]{
			{Title: content.Text("Date"), DataIndex: "date"},
			{Title: content.Text("Name"), DataIndex: "name"},
			{
				Title: content.Text("Status"),
				Key:   "status",
				Render: func(context.Context, value.Value, release, int) (content.Node, error) {
					return content.View(badge.New(badge.Props{Status: option.Some(badge.Success), Text: content.Text("Finished")})), nil
				},
			},
			{Title: content.Text("Upgrade Status"), DataIndex: "upgraded"},
			{
				Title: content.Text("Action"),
				Key:   "action",
				Render: func(context.Context, value.Value, release, int) (content.Node, error) {
					return content.View(row(link("Pause"), link("Stop"), link("More"))), nil
				},
			},
		}
		return content.View(table.New(table.Props[release]{DataSource: rows, Columns: cols, Pagination: false})), nil
	}
	var cols []table.Column[release]
	for _, label := range []string{"Name", "Platform", "Version", "Upgraded", "Creator", "Date"} {
		cols = append(cols, table.Column[release]{Title: content.Text(label), DataIndex: strings.ToLower(label)})
	}
	cols = append(
		cols,
		table.Column[release]{
			Key:   "action",
			Title: content.Text("Action"),
			Render: func(context.Context, value.Value, release, int) (content.Node, error) {
				return content.View(link("Publish")), nil
			},
		},
	)
	var examples []templ.Component
	for _, size := range []config.Size{config.Large, config.Medium, config.Small} {
		node, err := renderTable(
			mux,
			app,
			"nested-"+string(size),
			table.Props[release]{
				Columns:    cols,
				DataSource: data,
				Size:       size,
				Expandable: table.Expandable[release, string]{ExpandedRowRender: inner, DefaultExpandedRowKeys: option.Some([]string{"0"})},
			},
		)
		if err != nil {
			return nil, err
		}
		examples = append(examples, node)
	}
	return stack(examples...), nil
}
