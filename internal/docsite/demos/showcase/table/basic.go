package tabledemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
	"strconv"
	"strings"
)

type person struct {
	Key      string   `json:"key"`
	Name     string   `json:"name"`
	Age      int      `json:"age"`
	Address  string   `json:"address"`
	Tags     []string `json:"tags,omitempty"`
	Children []person `json:"children,omitempty"`
}

func people() []person {
	return []person{
		{
			Key:     "1",
			Name:    "John Brown",
			Age:     32,
			Address: "New York No. 1 Lake Park",
			Tags:    []string{"nice", "developer"},
		},
		{Key: "2", Name: "Jim Green", Age: 42, Address: "London No. 1 Lake Park", Tags: []string{"kawaii"}},
		{Key: "3", Name: "Joe Black", Age: 32, Address: "Sydney No. 1 Lake Park", Tags: []string{"cool", "teacher"}},
	}
}

func records() []person {
	return append(people(), person{Key: "4", Name: "Jim Red", Age: 32, Address: "London No. 2 Lake Park"})
}

func edwards(count int) []person {
	data := make([]person, count)
	for i := range data {
		data[i] = person{
			Key:     strconv.Itoa(i),
			Name:    fmt.Sprintf("Edward King %d", i),
			Age:     32,
			Address: fmt.Sprintf("London, Park Lane no. %d", i),
		}
	}
	return data
}

func columns() []table.Column[person] {
	return []table.Column[person]{
		{Key: "name", DataIndex: "name", Title: content.Text("Name")},
		{Key: "age", DataIndex: "age", Title: content.Text("Age")},
		{Key: "address", DataIndex: "address", Title: content.Text("Address")},
	}
}

func renderTable[R any](mux *http.ServeMux, app *antgo.App, id string, p table.Props[R]) (templ.Component, error) {
	p.ID = "demo-table-" + id
	r, err := table.NewRenderer("/actions/table/render/"+id, p, table.RendererConfig[R]{Version: id + "@1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(r.Path(), app.EventHandler(r))
	return r.Table(), nil
}

func details() []table.Column[person] {
	cols := columns()
	cols[0].Render = func(_ context.Context, _ value.Value, r person, _ int) (content.Node, error) {
		return content.View(link(r.Name)), nil
	}
	tags := table.Column[person]{
		Key:   "tags",
		Title: content.Text("Tags"),
		Render: func(_ context.Context, _ value.Value, r person, _ int) (content.Node, error) {
			var labels []templ.Component
			for _, label := range r.Tags {
				color := "green"
				if len(label) > 5 {
					color = "geekblue"
				}
				if label == "loser" {
					color = "volcano"
				}
				labels = append(labels, tag.New(tag.Props{Color: option.Some(color)}, antgo.Text(strings.ToUpper(label))))
			}
			return content.View(flex.New(flex.Props{Gap: 4, Wrap: true}, labels...)), nil
		},
	}
	action := table.Column[person]{
		Key:   "action",
		Title: content.Text("Action"),
		Render: func(_ context.Context, _ value.Value, r person, _ int) (content.Node, error) {
			return content.View(row(link("Invite "+r.Name), link("Delete"))), nil
		},
	}
	return append(cols, tags, action)
}

// Demo: basic
func Basic(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return renderTable(mux, app, "basic", table.Props[person]{DataSource: people(), Columns: details()})
}

// Demo: jsx
func Jsx(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	split := func(name, title string, index int) table.Column[person] {
		return table.Column[person]{
			Key:   name,
			Title: content.Text(title),
			Render: func(_ context.Context, _ value.Value, r person, _ int) (content.Node, error) {
				return content.Text(strings.SplitN(r.Name, " ", 2)[index]), nil
			},
		}
	}
	cols := details()
	cols[0] = table.Column[person]{
		Key:      "name",
		Title:    content.Text("Name"),
		Children: []table.Column[person]{split("firstName", "First Name", 0), split("lastName", "Last Name", 1)},
	}
	return renderTable(mux, app, "group-name", table.Props[person]{DataSource: people(), Columns: cols})
}

// Demo: size
func Size() templ.Component {
	return stack(
		antgo.Text("Medium size table"),
		table.New(table.Props[person]{Columns: columns(), DataSource: people(), Size: config.Middle}),
		antgo.Text("Small size table"),
		table.New(table.Props[person]{Columns: columns(), DataSource: people(), Size: config.Small}),
	)
}

// Demo: bordered
func Bordered(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	cols := columns()
	cols[1] = table.Column[person]{
		Key:   "money",
		Title: content.Text("Cash Assets"),
		Align: "right",
		Render: func(_ context.Context, _ value.Value, _ person, index int) (content.Node, error) {
			return content.Text([]string{"￥300,000.00", "￥1,256,000.00", "￥120,000.00"}[index]), nil
		},
	}
	return renderTable(
		mux,
		app,
		"bordered",
		table.Props[person]{
			Columns:    cols,
			DataSource: people(),
			Bordered:   true,
			Title:      func(context.Context, []person) (content.Node, error) { return content.Text("Header"), nil },
			Footer:     func(context.Context, []person) (content.Node, error) { return content.Text("Footer"), nil },
		},
	)
}

// Demo: responsive
func Responsive(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	cols := columns()
	cols[0].Title = content.Text("Name (all screens)")
	cols[1].Title = content.Text("Age (medium screen or bigger)")
	cols[1].Responsive = []grid.Breakpoint{grid.MD}
	cols[2].Title = content.Text("Address (large screen or bigger)")
	cols[2].Responsive = []grid.Breakpoint{grid.LG}
	return renderTable(mux, app, "responsive", table.Props[person]{Columns: cols, DataSource: people()})
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Wrap: true, Gap: 16, Align: "center"}, items...)
}

func link(label string) templ.Component {
	return element.New("a", element.Props{Attrs: templ.Attributes{"href": "#"}}, antgo.Text(label))
}
