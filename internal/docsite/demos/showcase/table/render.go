package tabledemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"math/rand/v2"
	"net/http"
	"strconv"
)

func longColumns(tips bool) []table.Column[person] {
	cols := columns()
	cols[0].Width = 100
	cols[1].Width = 70
	for _, title := range []string{"Long Column Long Column Long Column", "Long Column Long Column", "Long Column"} {
		cols = append(cols, table.Column[person]{Key: title, Title: content.Text(title), DataIndex: "address"})
	}
	for i := 2; i < len(cols); i++ {
		cols[i].Ellipsis = true
		if tips {
			cols[i].Ellipsis = table.EllipsisOptions{ShowTitle: option.Some(false)}
			cols[i].Render = func(_ context.Context, _ value.Value, r person, _ int) (content.Node, error) {
				return content.View(tooltip.New(tooltip.Props{Title: content.Text(r.Address), Placement: tooltip.TopLeft}, antgo.Text(r.Address))), nil
			}
		}
	}
	return cols
}

// Demo: ellipsis
func Ellipsis() templ.Component {
	return table.New(table.Props[person]{Columns: longColumns(false), DataSource: people()})
}

// Demo: ellipsis-custom-tooltip
func EllipsisCustomTooltip(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return renderTable(mux, app, "ellipsis-tooltip", table.Props[person]{Columns: longColumns(true), DataSource: people()})
}

// Demo: column-defaults
func ColumnDefaults() templ.Component {
	type entry struct {
		Key         string `json:"key"`
		Name        string `json:"name"`
		Description string `json:"description"`
		Address     string `json:"address"`
	}
	data := []entry{
		{
			"1",
			"John Brown",
			"Shared column props let repeated column settings live on the table.",
			"No. 1 Lake Park Road, Hangzhou, Zhejiang, China",
		},
		{
			"2",
			"Jim Green",
			"Columns can still override the default alignment or other shared props.",
			"No. 99 Garden Avenue, Pudong, Shanghai, China",
		},
	}
	cols := []table.Column[entry]{
		{Title: content.Text("Name"), DataIndex: "name", Width: 130},
		{Title: content.Text("Description"), DataIndex: "description", Align: "left"},
		{Title: content.Text("Address"), DataIndex: "address"},
	}
	return table.New(table.Props[entry]{
		Columns:    cols,
		Column:     &table.Column[entry]{Align: "center", Ellipsis: true},
		DataSource: data,
		Pagination: false,
	})
}

// Demo: custom-empty
func CustomEmpty(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "table-custom-empty"
	var clear, load event.Binding[button.Click]
	render := func(count int) templ.Component {
		p := table.Props[person]{Columns: columns(), DataSource: edwards(count), Bordered: true}
		if count == 0 {
			p.EmptyText = content.View(empty.New(
				empty.Props{Description: content.Text("No Data")},
				button.New(button.Props{Type: button.Primary, OnClick: load}, antgo.Text("Toggle Data")),
			))
			return table.New(p)
		}
		return stack(button.New(button.Props{Type: button.Primary, OnClick: clear}, antgo.Text("Toggle Data")), table.New(p))
	}
	for _, show := range []bool{true, false} {
		ep, err := event.NewEndpoint[button.Click](
			"/actions/table/data/"+strconv.FormatBool(show),
			func(context.Context, button.Click) (event.Result, error) {
				n := 0
				if show {
					n = 1 + rand.IntN(9)
				}
				return event.Result{Fragments: []event.Fragment{event.Replace(id, render(n))}}, nil
			},
			event.WithRegions(id),
		)
		if err != nil {
			return nil, err
		}
		mux.Handle(ep.Path(), app.EventHandler(ep))
		if show {
			load = ep.Binding()
		} else {
			clear = ep.Binding()
		}
	}
	return antgo.Region(id, render(5)), nil
}

// Demo: summary
func Summary(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type loan struct {
		Key       string `json:"key"`
		Name      string `json:"name"`
		Borrow    int    `json:"borrow"`
		Repayment int    `json:"repayment"`
	}
	data := []loan{{"1", "John Brown", 10, 33}, {"2", "Jim Green", 100, 0}, {"3", "Joe Black", 10, 10}, {"4", "Jim Red", 75, 45}}
	summary := func(_ context.Context, rows []loan) (table.Summary, error) {
		var borrow, repaid int
		for _, r := range rows {
			borrow += r.Borrow
			repaid += r.Repayment
		}
		return table.Summary{Rows: []table.SummaryRow{
			{
				Key: key.String("total"),
				Cells: []table.SummaryCell{
					{Index: 0, Content: content.Text("Total")},
					{Index: 1, Content: content.Text(strconv.Itoa(borrow))},
					{Index: 2, Content: content.Text(strconv.Itoa(repaid))},
				},
			},
			{
				Key: key.String("balance"),
				Cells: []table.SummaryCell{
					{Index: 0, Content: content.Text("Balance")},
					{Index: 1, ColSpan: option.Some(2), Content: content.Text(strconv.Itoa(borrow - repaid))},
				},
			},
		}}, nil
	}
	totals, err := renderTable(
		mux,
		app,
		"totals",
		table.Props[loan]{
			Columns: []table.Column[loan]{
				{Title: content.Text("Name"), DataIndex: "name"},
				{Title: content.Text("Borrow"), DataIndex: "borrow"},
				{Title: content.Text("Repayment"), DataIndex: "repayment"},
			},
			DataSource: data,
			Bordered:   true,
			Pagination: false,
			Summary:    summary,
		},
	)
	if err != nil {
		return nil, err
	}
	rows := edwards(20)
	for i := range rows {
		rows[i].Name = []string{"Light", "Bamboo", "Little"}[i%3]
		rows[i].Address = fmt.Sprintf("This is a description %d", i)
	}
	fixed, err := renderTable(
		mux,
		app,
		"fixed-summary",
		table.Props[person]{
			DataSource: rows,
			Columns: []table.Column[person]{
				{Title: content.Text("Name"), DataIndex: "name", Fixed: table.FixStart, Width: 120},
				{Title: content.Text("Description"), DataIndex: "address"},
			},
			Pagination: false,
			Bordered:   true,
			Scroll:     &table.ScrollConfig{X: 2000, Y: 500},
			Summary: func(context.Context, []person) (table.Summary, error) {
				return table.Summary{
					Fixed: true,
					Rows:  []table.SummaryRow{{Cells: []table.SummaryCell{{Index: 0, Content: content.Text("Summary")}, {Index: 1, Content: content.Text("This is a summary content")}}}},
				}, nil
			},
		},
	)
	if err != nil {
		return nil, err
	}
	return stack(totals, fixed), nil
}

// Demo: style-class
func StyleClass(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	cols := columns()
	cols = append(
		cols,
		table.Column[person]{
			Key:   "description",
			Title: content.Text("Description"),
			Render: func(_ context.Context, _ value.Value, r person, _ int) (content.Node, error) {
				return content.Text(description(r)), nil
			},
		},
	)
	sample := func(id, label string, p table.Props[person]) (templ.Component, error) {
		p.Columns = cols
		p.DataSource = append(people(), person{Key: "4", Name: "Disabled User", Age: 99, Address: "Sydney No. 2 Lake Park"})
		p.Title = func(context.Context, []person) (content.Node, error) { return content.Text(label), nil }
		p.Footer = p.Title
		return renderTable(mux, app, id, p)
	}
	first, err := sample(
		"object-styles",
		"Table Object Styles",
		table.Props[person]{Styles: semantic.Styles{
			"root":            {"padding": "10px", "border-radius": "8px"},
			"pagination.root": {"padding": "10px"},
			"body.row":        {"outline": "1px dashed rgba(226,225,225,0.1)"},
			"body.cell":       {"outline": "1px dashed rgba(226,225,225,0.1)"},
		}},
	)
	if err != nil {
		return nil, err
	}
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(table.Props[person]).Size == config.Middle {
			return semantic.Slots{Styles: semantic.Styles{
				"root":        {"border-radius": "8px", "box-shadow": "0 4px 20px rgba(0,0,0,0.3)"},
				"title":       {"background-image": "linear-gradient(90deg,#6a5acd,#836fff)", "color": "#fff"},
				"header.cell": {"color": "#836fff"},
				"footer":      {"color": "#9ca3af"},
			}}
		}
		return semantic.Slots{}
	}
	second, err := sample("function-styles", "Table Function Styles", table.Props[person]{ResolveSemantic: resolve, Size: config.Middle})
	if err != nil {
		return nil, err
	}
	return stack(first, second), nil
}
