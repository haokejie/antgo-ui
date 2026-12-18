package tabledemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
	"strings"
)

func sortable(kind string) element.Renderer {
	return func(attrs templ.Attributes, child templ.Component) templ.Component {
		attrs["draggable"] = "true"
		attrs["data-table-drag"] = kind
		return element.HTML(kind)(attrs, child)
	}
}

// Demo: drag-sorting
func DragSorting(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return renderTable(
		mux,
		app,
		"drag-rows",
		table.Props[person]{
			Class:      "table-demo-sort",
			Columns:    columns(),
			DataSource: records(),
			Pagination: false,
			Components: table.Components{BodyRow: sortable("tr")},
		},
	)
}

// Demo: drag-column-sorting
func DragColumnSorting(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type user struct {
		Key     string `json:"key"`
		Name    string `json:"name"`
		Gender  string `json:"gender"`
		Age     int    `json:"age"`
		Email   string `json:"email"`
		Address string `json:"address"`
	}
	var users []user
	for i, r := range records() {
		users = append(users, user{r.Key, r.Name, "Male", r.Age, fmt.Sprintf("user.%d@example.com", i), r.Address})
	}
	var cols []table.Column[user]
	for _, name := range []string{"Name", "Gender", "Age", "Email", "Address"} {
		cols = append(cols, table.Column[user]{Title: content.Text(name), DataIndex: strings.ToLower(name)})
	}
	return renderTable(
		mux,
		app,
		"drag-columns",
		table.Props[user]{
			Class:      "table-demo-sort",
			DataSource: users,
			Columns:    cols,
			Pagination: false,
			Components: table.Components{HeaderCell: sortable("th")},
		},
	)
}

// Demo: drag-sorting-handler
func DragSortingHandler(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	handle := table.Column[person]{
		Key:   "drag",
		Width: 72,
		Render: func(context.Context, value.Value, person, int) (content.Node, error) {
			return content.View(element.New(
				"span",
				element.Props{Attrs: templ.Attributes{"draggable": "true", "data-table-drag": "tr", "aria-label": "Drag row"}},
				icons.HolderOutlined(),
			)), nil
		},
	}
	return renderTable(
		mux,
		app,
		"drag-handle",
		table.Props[person]{
			Class:      "table-demo-sort",
			Columns:    append([]table.Column[person]{handle}, columns()...),
			DataSource: records(),
			Pagination: false,
		},
	)
}
