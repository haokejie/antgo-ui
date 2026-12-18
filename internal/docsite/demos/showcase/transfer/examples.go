package transferdemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/components/transfer"
	"github.com/haokejie/antgo-ui/components/tree"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
	"slices"
	"strconv"
	"strings"
)

func data(size int) []transfer.Item {
	rows := make([]transfer.Item, size)
	for i := range rows {
		rows[i] = transfer.Item{
			Key:         strconv.Itoa(i),
			Title:       fmt.Sprintf("content%d", i+1),
			Description: fmt.Sprintf("description of content%d", i+1),
		}
	}
	return rows
}
func props(id string) transfer.Props[string] {
	return transfer.Props[string]{
		Ref: transfer.NewRef("transfer-" + id), DataSource: data(20),
		Titles:         []content.Node{content.Text("Source"), content.Text("Target")},
		BindTargetKeys: state.Bind(state.New("transfer-"+id+"-keys", []string{"11", "12", "13", "14", "15", "16", "17", "18", "19"})),
		Render: func(item transfer.Item) transfer.RenderResult {
			return transfer.RenderResult{Label: content.Text(item.Title)}
		},
	}
}
func viewport(view templ.Component) templ.Component {
	return element.New("div", element.Props{
		Style: semantic.Style{"max-width": "100%", "overflow-x": "auto"},
		Attrs: templ.Attributes{"tabindex": 0, "aria-label": "Transfer"},
	},
		element.New("div", element.Props{Style: semantic.Style{"min-width": "max-content"}}, view))
}
func customList(mux *http.ServeMux, app *antgo.App, p transfer.Props[string], build func(transfer.ListInfo[string]) templ.Component) (templ.Component, error) {
	renderer, err := transfer.NewRenderer("/queries/"+p.Ref.ID(), p, transfer.RendererConfig[string]{Version: p.Ref.ID() + "@1", ListRender: func(_ context.Context, info transfer.ListInfo[string]) (content.Node, error) {
		return content.View(build(info)), nil
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	return viewport(renderer.Transfer()), nil
}
func choice(info transfer.ListInfo[string], key, text string) templ.Component {
	checked := slices.Contains(info.SelectedKeys, key)
	return checkbox.New(
		checkbox.Props{
			ID:       info.Ref.ID() + "-choice-" + key,
			Checked:  option.Some(checked),
			OnChange: event.Do[checkbox.Change](info.Select(key, !checked)),
			Disabled: option.Some(info.Disabled),
		},
		antgo.Text(text),
	)
}

// Demo: basic
func Basic() templ.Component {
	p := props("basic")
	p.BindSelectedKeys = state.Bind(state.New("transfer-picked", []string{}))
	return viewport(transfer.New(p))
}

// Demo: oneWay
func OneWay(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	p := props("one-way")
	p.OneWay = true
	var target []string
	for i := range p.DataSource {
		p.DataSource[i].Disabled = i%3 == 0
		if i%3 == 2 {
			target = append(target, strconv.Itoa(i))
		}
	}
	p.BindTargetKeys = state.Bind(state.New("transfer-one-way-selected", target))
	field := func(e switcher.Change) templ.Component {
		current := p
		current.Disabled = option.Some(e.Checked)
		return viewport(transfer.New(current))
	}
	change, err := updateRegion(mux, app, "transfer-disabled", field)
	if err != nil {
		return nil, err
	}
	return column(
		antgo.Region("transfer-disabled", field(switcher.Change{})),
		row(antgo.Text("Disabled"), switcher.New(switcher.Props{OnChange: change})),
	), nil
}

// Demo: search
func Search() templ.Component {
	p := props("search")
	p.ShowSearch = true
	p.Render = func(item transfer.Item) transfer.RenderResult {
		return transfer.RenderResult{Label: content.Text(item.Title), Value: option.Some(item.Title + " " + item.Description)}
	}
	return viewport(transfer.New(p))
}

// Demo: advanced
func Advanced() templ.Component {
	p := props("advanced")
	target := state.New("transfer-reload", []string{"0", "2", "4", "6", "8"})
	p.BindTargetKeys = state.Bind(target)
	p.ShowSearch = true
	p.Styles = semantic.Styles{"section": {"width": "250px", "height": "300px"}}
	p.Actions = []content.Node{content.Text("to right"), content.Text("to left")}
	p.Render = func(item transfer.Item) transfer.RenderResult {
		return transfer.RenderResult{Label: content.Text(item.Title + "-" + item.Description)}
	}
	reload := func(label string, keys []string) content.Node {
		return content.View(button.New(
			button.Props{
				Size:    button.Small,
				Style:   semantic.Style{"margin": "8px"},
				OnClick: event.Do[button.Click](state.Set(target, keys)),
			},
			antgo.Text(label),
		))
	}
	p.Footer = []content.Node{
		reload("Left button reload", []string{"0", "1", "2", "3"}),
		reload("Right button reload", []string{"10", "11", "12", "13"}),
	}
	return viewport(transfer.New(p))
}

// Demo: custom-item
func CustomItem() templ.Component {
	p := props("custom-item")
	p.Styles = semantic.Styles{"section": {"width": "250px", "height": "300px"}}
	p.Render = func(item transfer.Item) transfer.RenderResult {
		text := item.Title + "-" + item.Description
		return transfer.RenderResult{
			Label: content.View(element.New("span", element.Props{Attrs: templ.Attributes{"title": text}}, antgo.Text(text))),
			Value: option.Some(text),
		}
	}
	return viewport(transfer.New(p))
}

// Demo: actions
func Actions() templ.Component {
	p := props("actions")
	p.RenderAction = func(info transfer.ActionInfo) content.Node {
		if info.Direction == transfer.Right {
			return info.Render(button.Props{Type: button.Primary, Icon: icons.RightOutlined(), IconPlacement: button.End}, antgo.Text("Add"))
		}
		return info.Render(button.Props{Icon: icons.LeftOutlined()}, antgo.Text("Remove"))
	}
	return viewport(transfer.New(p))
}

// Demo: large-data
func LargeData(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	// Keep the first page responsive. The size switch loads the complete data set on demand.
	makeList := func(size int) (templ.Component, error) {
		id := "transfer-large-" + strconv.Itoa(size)
		p := props("large-" + strconv.Itoa(size))
		p.DataSource = data(size)
		p.Pagination = transfer.PaginationConfig{PageSize: option.Some(10.0)}
		p.ShowSearch = true
		var keys []string
		for i := 0; i < size; i += 2 {
			keys = append(keys, strconv.Itoa(i))
		}
		p.BindTargetKeys = state.Bind(state.New(id+"-selected", keys))
		field := func(e switcher.Change) templ.Component {
			view := p
			view.OneWay = e.Checked
			return viewport(transfer.New(view))
		}
		change, err := updateRegion(mux, app, id+"-view", field)
		if err != nil {
			return nil, err
		}
		return column(
			antgo.Region(id+"-view", field(switcher.Change{})),
			row(antgo.Text("One Way"), switcher.New(switcher.Props{OnChange: change})),
		), nil
	}
	preview, err := makeList(200)
	if err != nil {
		return nil, err
	}
	full, err := makeList(2000)
	if err != nil {
		return nil, err
	}
	const id = "transfer-data-size"
	change, err := updateRegion(mux, app, id, func(e switcher.Change) templ.Component {
		if e.Checked {
			return full
		}
		return preview
	})
	if err != nil {
		return nil, err
	}
	return column(antgo.Region(id, preview), row(antgo.Text("2,000 Items"), switcher.New(switcher.Props{OnChange: change}))), nil
}

// Demo: table-transfer
func TableTransfer(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	p := props("table")
	p.ShowSearch = true
	p.Styles = semantic.Styles{"section": {"width": "330px", "height": "370px"}}
	type record struct {
		Key         string `json:"key"`
		Name        string `json:"name"`
		Description string `json:"description"`
	}
	return customList(mux, app, p, func(info transfer.ListInfo[string]) templ.Component {
		var records []record
		for _, item := range info.FilteredItems {
			records = append(records, record{fmt.Sprint(item.Key), item.Title, item.Description})
		}
		columns := []table.Column[record]{{Key: "name", Title: content.Text("Name"), DataIndex: "name", Render: func(_ context.Context, _ value.Value, r record, _ int) (content.Node, error) {
			return content.View(choice(info, r.Key, r.Name)), nil
		}}, {Key: "description", Title: content.Text("Description"), DataIndex: "description"}}
		return table.New(table.Props[record]{DataSource: records, Columns: columns, Pagination: false, Size: "small"})
	})
}

// Demo: tree-transfer
func TreeTransfer(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	p := props("tree")
	p.ShowSelectAll = option.Some(false)
	p.BindTargetKeys = state.Bind(state.New("transfer-tree-picked", []string{}))
	p.DataSource = nil
	for _, key := range []string{"0-0", "0-1", "0-1-0", "0-1-1", "0-2", "0-3", "0-4"} {
		p.DataSource = append(p.DataSource, transfer.Item{Key: key, Title: key})
	}
	return customList(mux, app, p, func(info transfer.ListInfo[string]) templ.Component {
		var roots, children []tree.Node
		for _, item := range info.FilteredItems {
			key := item.Title
			node := tree.Node{Key: key, Title: content.View(choice(info, key, key))}
			if strings.HasPrefix(key, "0-1-") {
				children = append(children, node)
			} else {
				roots = append(roots, node)
			}
		}
		if len(children) > 0 {
			if i := slices.IndexFunc(roots, func(n tree.Node) bool { return n.Key == "0-1" }); i >= 0 {
				roots[i].Children = children
			} else {
				roots = append(roots, children...)
			}
		}
		return tree.New(tree.Props[string]{TreeData: roots, DefaultExpandAll: true, Selectable: option.Some(false)})
	})
}

// Demo: status
func Status() templ.Component {
	return column(
		viewport(transfer.New(transfer.Props[string]{Status: "error"})),
		viewport(transfer.New(transfer.Props[string]{Status: "warning", ShowSearch: true})),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	p := props("styles")
	p.Styles = semantic.Styles{"section": {"background-color": "rgba(250,250,250,0.5)"}, "header": {"color": "#1677ff"}}
	q := props("function")
	q.OneWay = true
	q.ResolveSemantic = func(info semantic.Info) semantic.Slots {
		if info.Props.(transfer.Props[string]).OneWay {
			return semantic.Slots{Styles: semantic.Styles{"section": {"border-color": "#722ed1"}, "header": {"color": "#722ed1"}}}
		}
		return semantic.Slots{}
	}
	return column(viewport(transfer.New(p)), viewport(transfer.New(q)))
}

func column(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small"}, items...)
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
