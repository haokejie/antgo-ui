package tabledemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
	"slices"
	"strconv"
)

func wideColumns(count int) []table.Column[person] {
	var cols []table.Column[person]
	for n := 1; n <= count; n++ {
		key := strconv.Itoa(n)
		cols = append(cols, table.Column[person]{Key: key, Title: content.Text("Column " + key), DataIndex: "address", Width: 180})
	}
	return cols
}

func fixedTable(gaps bool) table.Props[person] {
	cols := columns()[:2]
	cols[0].Title = content.Text("Full Name")
	cols[0].Width = 100
	cols[0].Fixed = table.FixStart
	cols[1].Width = 100
	cols = append(cols, wideColumns(20)...)
	action := func(id string, fixed bool) table.Column[person] {
		col := table.Column[person]{
			Key:   "action" + id,
			Title: content.Text("Action " + id),
			Width: 100,
			Render: func(context.Context, value.Value, person, int) (content.Node, error) {
				return content.View(link("action")), nil
			},
		}
		if fixed {
			col.Fixed = table.FixEnd
		}
		return col
	}
	if gaps {
		cols[2].Fixed = table.FixStart
		cols = append(cols, action("1", true), action("2", false), action("3", true))
	} else {
		cols[1].Fixed = table.FixStart
		cols = append(cols, action("", true))
	}
	rows := []person{
		{Key: "1", Name: "Olivia", Age: 32, Address: "New York Park"},
		{Key: "2", Name: "Ethan", Age: 40, Address: "London Park"},
	}
	return table.Props[person]{
		Columns:    cols,
		DataSource: rows,
		Pagination: false,
		Bordered:   gaps,
		Scroll:     &table.ScrollConfig{X: "max-content"},
	}
}

// Demo: fixed-header
func FixedHeader() templ.Component {
	cols := columns()
	cols[0].Width = 150
	cols[1].Width = 150
	return table.New(table.Props[person]{
		Columns:    cols,
		DataSource: edwards(100),
		Pagination: table.PaginationConfig{PageSize: option.Some(50.0)},
		Scroll:     &table.ScrollConfig{Y: 275},
	})
}

// Demo: auto-height
func AutoHeight(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "table-auto-height-preview"
	render := func(e switcher.Change) templ.Component {
		n := 2
		if e.Checked {
			n = 30
		}
		return element.New(
			"div",
			element.Props{Style: semantic.Style{"height": "400px", "box-sizing": "border-box", "padding": "16px", "background": "rgba(140,140,140,0.03)"}},
			table.New(table.Props[person]{
				Columns:    columns(),
				DataSource: edwards(n),
				Scroll:     &table.ScrollConfig{Y: "calc(400px - 152px)"},
				Style:      semantic.Style{"height": "100%"},
			}),
		)
	}
	change, err := update(mux, app, id, render)
	if err != nil {
		return nil, err
	}
	return antgo.Group(
		switcher.New(switcher.Props{
			DefaultChecked:    option.Some(true),
			CheckedChildren:   antgo.Text("More Data"),
			UncheckedChildren: antgo.Text("Less Data"),
			OnChange:          change,
		}),
		antgo.Region(id, render(switcher.Change{Checked: true})),
	), nil
}

// Demo: fixed-columns
func FixedColumns(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return renderTable(mux, app, "fixed-cols", fixedTable(false))
}

// Demo: fixed-gapped-columns
func FixedGappedColumns(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return renderTable(mux, app, "fixed-gaps", fixedTable(true))
}

// Demo: fixed-columns-header
func FixedColumnsHeader(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	p := fixedTable(false)
	p.DataSource = edwards(100)
	p.Pagination = table.PaginationConfig{}
	p.Scroll.Y = 275
	return renderTable(mux, app, "fixed-both", p)
}

// Demo: hidden-columns
func HiddenColumns(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "table-visible-columns"
	var options []checkbox.GroupOption[string]
	var initial []string
	for _, col := range wideColumns(8) {
		options = append(options, checkbox.GroupOption[string]{Value: col.Key, Label: antgo.Text(col.Title.TextValue())})
		initial = append(initial, col.Key)
	}
	render := func(e checkbox.GroupChange[string]) templ.Component {
		cols := wideColumns(8)
		for i := range cols {
			cols[i].Hidden = !slices.Contains(e.Values, cols[i].Key)
		}
		return table.New(table.Props[person]{Columns: cols, DataSource: people(), Scroll: &table.ScrollConfig{X: "max-content"}})
	}
	change, err := update(mux, app, id, render)
	if err != nil {
		return nil, err
	}
	return stack(
		checkbox.Group(checkbox.GroupProps[string]{Options: options, DefaultValue: option.Some(initial), OnChange: change}),
		antgo.Region(id, render(checkbox.GroupChange[string]{Values: initial})),
	), nil
}

// Demo: grouping-columns
func GroupingColumns() templ.Component {
	type employee struct {
		Key            int    `json:"key"`
		Name           string `json:"name"`
		Age            int    `json:"age"`
		Street         string `json:"street"`
		Building       string `json:"building"`
		Number         int    `json:"number"`
		CompanyAddress string `json:"companyAddress"`
		CompanyName    string `json:"companyName"`
		Gender         string `json:"gender"`
	}
	rows := make([]employee, 100)
	for i := range rows {
		rows[i] = employee{i, "John Brown", i + 1, "Lake Park", "C", 2035, "Lake Street 42", "SoftLake Co", "M"}
	}
	cols := []table.Column[employee]{
		{Key: "name", Title: content.Text("Name"), DataIndex: "name", Width: 120, Fixed: table.FixStart},
		{
			Key:   "other",
			Title: content.Text("Other"),
			Children: []table.Column[employee]{
				{Title: content.Text("Age"), DataIndex: "age", Width: 90, Sorter: compare("age")},
				{
					Title: content.Text("Address"),
					Key:   "address",
					Children: []table.Column[employee]{
						{Title: content.Text("Street"), DataIndex: "street", Width: 160},
						{
							Title: content.Text("Block"),
							Key:   "block",
							Children: []table.Column[employee]{
								{Title: content.Text("Building"), DataIndex: "building", Width: 110},
								{Title: content.Text("Door No."), DataIndex: "number", Width: 110},
							},
						},
					},
				},
			},
		},
		{
			Title: content.Text("Company"),
			Key:   "company",
			Children: []table.Column[employee]{
				{Title: content.Text("Company Address"), DataIndex: "companyAddress", Width: 200},
				{Title: content.Text("Company Name"), DataIndex: "companyName", Width: 180},
			},
		},
		{Title: content.Text("Gender"), DataIndex: "gender", Width: 90, Fixed: table.FixEnd},
	}
	return table.New(table.Props[employee]{
		Columns:    cols,
		DataSource: rows,
		Size:       config.Middle,
		Bordered:   true,
		Scroll:     &table.ScrollConfig{X: "calc(700px + 50%)", Y: 235},
	})
}

// Demo: sticky
func Sticky(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	p := fixedTable(false)
	p.Columns = append(p.Columns[:10], p.Columns[len(p.Columns)-1])
	p.DataSource = edwards(100)
	p.Sticky = table.StickyConfig{OffsetHeader: option.Some(64.0)}
	const id = "table-sticky-preview"
	var top, bottom templ.Component
	change, err := update(mux, app, id, func(e switcher.Change) templ.Component {
		if e.Checked {
			return top
		}
		return bottom
	})
	if err != nil {
		return nil, err
	}
	example := func(position table.SummaryPosition) (templ.Component, error) {
		settings := p
		settings.Summary = func(context.Context, []person) (table.Summary, error) {
			toggle := switcher.New(switcher.Props{
				DefaultChecked:    option.Some(position == table.SummaryTop),
				CheckedChildren:   antgo.Text("Fixed Top"),
				UncheckedChildren: antgo.Text("Fixed Top"),
				OnChange:          change,
			})
			return table.Summary{
				Fixed: position,
				Rows: []table.SummaryRow{{Cells: []table.SummaryCell{
					{Index: 0, ColSpan: option.Some(2), Content: content.View(toggle)},
					{Index: 2, ColSpan: option.Some(8), Content: content.Text("Scroll Context")},
					{Index: 10, Content: content.Text("Fix Right")},
				}}},
			}, nil
		}
		return renderTable(mux, app, "sticky-"+string(position), settings)
	}
	top, err = example(table.SummaryTop)
	if err != nil {
		return nil, err
	}
	bottom, err = example(table.SummaryBottom)
	if err != nil {
		return nil, err
	}
	return antgo.Region(id, bottom), nil
}

// Demo: colspan-rowspan
func ColspanRowspan(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type contact struct {
		Key     string `json:"key"`
		Name    string `json:"name"`
		Age     int    `json:"age"`
		Tel     string `json:"tel"`
		Phone   string `json:"phone"`
		Address string `json:"address"`
	}
	data := []contact{
		{"1", "John Brown", 32, "0571-22098909", "18889898989", "New York No. 1 Lake Park"},
		{"2", "Jim Green", 42, "0571-22098333", "18889898888", "London No. 1 Lake Park"},
		{"3", "Joe Black", 32, "0575-22098909", "18900010002", "Sydney No. 1 Lake Park"},
		{"4", "Jim Red", 18, "0575-22098909", "18900010002", "London No. 2 Lake Park"},
		{"5", "Jake White", 18, "0575-22098909", "18900010002", "Dublin No. 2 Lake Park"},
	}
	cols := []table.Column[contact]{
		{Title: content.Text("RowHead"), DataIndex: "key", RowScope: "row"},
		{Title: content.Text("Name"), DataIndex: "name"},
		{Title: content.Text("Age"), DataIndex: "age"},
		{Title: content.Text("Home phone"), DataIndex: "tel", ColSpan: option.Some(2)},
		{Title: content.Text("Phone"), DataIndex: "phone", ColSpan: option.Some(0)},
		{Title: content.Text("Address"), DataIndex: "address"},
	}
	for i := 1; i < len(cols); i++ {
		cols[i].OnCell = func(_ context.Context, _ contact, index int) (table.CellProps, error) {
			p := table.CellProps{}
			switch {
			case index == 1 && i == 1:
				p.ColSpan = option.Some(5)
			case index == 1:
				p.ColSpan = option.Some(0)
			case i == 3 && index == 3:
				p.RowSpan = option.Some(2)
			case i == 3 && index == 4:
				p.RowSpan = option.Some(0)
			}
			return p, nil
		}
	}
	return renderTable(mux, app, "merge-cells", table.Props[contact]{DataSource: data, Columns: cols, Bordered: true})
}
