package listdemo

import (
	"context"
	"errors"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/image"
	"github.com/haokejie/antgo-ui/components/list"
	"github.com/haokejie/antgo-ui/components/listy"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"strconv"
	"strings"
)

func headlines() []string {
	return []string{
		"Racing car sprays burning fuel into crowd.",
		"Japanese princess to wed commoner.",
		"Australian walks 100km after outback crash.",
		"Man charged over missing wedding girl.",
		"Los Angeles battles huge wildfires.",
	}
}

// Demo: simple
func Simple() templ.Component {
	var blocks []templ.Component
	for _, size := range []list.Size{list.Default, list.Small, list.Large} {
		label := string(size)
		blocks = append(
			blocks,
			divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text(strings.ToUpper(label[:1])+label[1:]+" Size")),
			list.New(list.Props[string]{
				Size:       size,
				Header:     content.Text("Header"),
				Footer:     content.Text("Footer"),
				Bordered:   true,
				DataSource: headlines(),
				RenderItem: func(text string, _ int) templ.Component { return list.Item(list.ItemProps{}, antgo.Text(text)) },
			}),
		)
	}
	return antgo.Group(blocks...)
}

const description = "Ant Design, a design language for background applications, is refined by Ant UED Team"

func entries(prefix string, n int) []string {
	rows := make([]string, n)
	for i := range rows {
		rows[i] = prefix + strconv.Itoa(i+1)
	}
	return rows
}

func meta(label, detail string) templ.Component {
	return list.Meta(list.MetaProps{
		Avatar:      content.View(avatar.New(avatar.Props{Src: content.Text("/static/docs/samples/avatar.svg")})),
		Title:       content.View(element.New("a", element.Props{Attrs: templ.Attributes{"href": "https://ant.design"}}, antgo.Text(label))),
		Description: content.Text(detail),
	})
}

func basicList() list.Props[string] {
	return list.Props[string]{
		DataSource: entries("Ant Design Title ", 4),
		RenderItem: func(title string, _ int) templ.Component {
			return list.Item(list.ItemProps{}, meta(title, description))
		},
	}
}

// Demo: basic
func Basic() templ.Component {
	return list.New(basicList())
}

func paged(mux *http.ServeMux, app *antgo.App, id string, p list.Props[string]) (templ.Component, error) {
	p.Ref = list.NewRef(id)
	renderer, err := list.NewRenderer("/actions/list/"+id, p, list.RendererConfig[string]{Version: id + "@1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	return renderer.List(), nil
}

// Demo: vertical
func Vertical(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	data := make([]string, 23)
	for i := range data {
		data[i] = fmt.Sprintf("ant design part %d", i)
	}
	return paged(
		mux,
		app,
		"list-articles",
		list.Props[string]{
			DataSource: data,
			ItemLayout: list.Vertical,
			Size:       list.Large,
			Pagination: &list.PaginationConfig{Props: pagination.Props{DefaultPageSize: option.Some(3.0)}},
			Footer:     content.View(antgo.Group(element.New("b", element.Props{}, antgo.Text("ant design")), antgo.Text(" footer part"))),
			RenderItem: func(title string, _ int) templ.Component {
				extra := image.New(image.Props{Width: 272, Src: "/static/card-cover.svg", Alt: option.Some("example"), Preview: false})
				return list.Item(
					list.ItemProps{
						Actions: []content.Node{content.View(antgo.Group(icons.StarOutlined(), antgo.Text(" 156"))), content.View(antgo.Group(icons.LikeOutlined(), antgo.Text(" 156"))), content.View(antgo.Group(icons.MessageOutlined(), antgo.Text(" 2")))},
						Extra:   content.View(extra),
					},
					meta(title, description+"."),
					antgo.Text("We supply a series of design principles, practical patterns and high quality design resources (Sketch and Axure), to help people create their product prototypes beautifully and efficiently."),
				)
			},
		},
	)
}

// Demo: pagination
func Pagination(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type settings struct {
		Position string `json:"position"`
		Align    string `json:"align"`
	}
	const id = "list-pagination-preview"
	initial := settings{"bottom", "center"}
	examples := map[settings]templ.Component{}
	positions := []string{"top", "bottom", "both"}
	aligns := []string{"start", "center", "end"}
	for _, position := range positions {
		for _, align := range aligns {
			p := basicList()
			p.Pagination = &list.PaginationConfig{
				Position: list.Position(position),
				Props:    pagination.Props{Align: pagination.Align(align), DefaultPageSize: option.Some(2.0)},
			}
			sample, err := paged(mux, app, "list-"+position+"-"+align, p)
			if err != nil {
				return nil, err
			}
			examples[settings{position, align}] = sample
		}
	}
	change, err := event.NewEndpoint[form.ValuesChange](
		"/actions/list/pagination",
		func(_ context.Context, e form.ValuesChange) (event.Result, error) {
			var s settings
			if err := e.AllValues.Decode(&s); err != nil {
				return event.Result{}, err
			}
			sample, ok := examples[s]
			if !ok {
				return event.Result{}, errors.New("invalid pagination setting")
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, sample)}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	control := func(name string, labels []string) templ.Component {
		return form.Item(
			form.ItemProps{Name: form.Path(name), Label: name},
			segmented.New(segmented.Props[string]{Options: segmented.Values(labels...)}),
		)
	}
	return antgo.Group(
		form.New(
			form.Props[settings]{ID: "list-pagination-fields", InitialValues: option.Some(initial), OnValuesChange: change.Binding()},
			control("position", positions),
			control("align", aligns),
		),
		antgo.Region(id, examples[initial]),
	), nil
}

func cards(count int, grid list.GridConfig) templ.Component {
	return list.New(list.Props[string]{
		Grid:       &grid,
		DataSource: entries("Title ", count),
		RenderItem: func(title string, _ int) templ.Component {
			return list.Item(list.ItemProps{}, card.New(card.Props{Title: content.Text(title)}, antgo.Text("Card content")))
		},
	})
}

// Demo: grid
func Grid() templ.Component {
	return cards(4, list.GridConfig{Gutter: 16, Column: 4})
}

// Demo: responsive
func Responsive() templ.Component {
	return cards(
		6,
		list.GridConfig{
			Gutter: 16,
			XS:     option.Some(1.0),
			SM:     option.Some(2.0),
			MD:     option.Some(4.0),
			LG:     option.Some(4.0),
			XL:     option.Some(6.0),
			XXL:    option.Some(3.0),
		},
	)
}

func sortable(grid, handle bool) templ.Component {
	p := list.Props[string]{DataSource: headlines()}
	if grid {
		p.Grid = &list.GridConfig{Column: 3, Gutter: 16, XS: option.Some(1.0), SM: option.Some(2.0), MD: option.Some(3.0)}
		p.DataSource = entries("Title ", 6)
	}
	p.RenderItem = func(text string, i int) templ.Component {
		item := list.ItemProps{Class: "demo-list-sortable"}
		label := antgo.Text(text)
		if !grid {
			label = antgo.Text(fmt.Sprintf("%d %s", i+1, text))
		}
		if handle {
			label = antgo.Group(
				element.New(
					"span",
					element.Props{Attrs: templ.Attributes{"draggable": "true", "aria-label": "Drag"}, Style: semantic.Style{"cursor": "move"}},
					icons.HolderOutlined(),
				),
				label,
			)
		} else {
			item.Attrs = templ.Attributes{"draggable": "true"}
			item.Style = semantic.Style{"cursor": "move"}
		}
		if grid {
			return list.Item(item, card.New(card.Props{Title: content.View(label)}, antgo.Text("Card content")))
		}
		return list.Item(item, label)
	}
	return list.New(p)
}

// Demo: drag-sorting
func DragSorting() templ.Component {
	return sortable(false, false)
}

// Demo: drag-sorting-handler
func DragSortingHandler() templ.Component {
	return sortable(false, true)
}

// Demo: grid-drag-sorting
func GridDragSorting() templ.Component {
	return sortable(true, false)
}

// Demo: grid-drag-sorting-handler
func GridDragSortingHandler() templ.Component {
	return sortable(true, true)
}

func people(n int) []string {
	names := []string{
		"Olivia Lee",
		"Ethan Davis",
		"Sophia Green",
		"Liam Lee",
		"Lucas Clark",
		"Ava Smith",
		"Emma Williams",
		"Noah Johnson",
	}
	people := make([]string, n)
	for i := range people {
		people[i] = names[i%len(names)]
	}
	return people
}

func feed(mux *http.ServeMux, app *antgo.App, id string, page int, auto bool) (templ.Component, error) {
	render := func(count int, more event.Binding[button.Click]) templ.Component {
		p := list.Props[string]{
			DataSource: people(count),
			RenderItem: func(name string, i int) templ.Component {
				if auto {
					return list.Item(list.ItemProps{}, meta(name, fmt.Sprintf("user.%d@example.com", i)), antgo.Text("Content"))
				}
				return list.Item(
					list.ItemProps{Actions: []content.Node{content.View(link("edit")), content.View(link("more"))}},
					meta(name, description),
					antgo.Text("content"),
				)
			},
		}
		if more.IsSet() {
			class := ""
			if auto {
				class = "demo-list-next"
			}
			p.LoadMore = content.View(button.New(button.Props{OnClick: more, Class: class}, antgo.Text("loading more")))
		} else {
			p.Footer = content.Text("It is all, nothing more 🤐")
		}
		return list.New(p)
	}
	var next event.Binding[button.Click]
	for count := page * 6; count > page; count -= page {
		more := next
		ep, err := event.NewEndpoint[button.Click](
			"/actions/list/"+id+"/"+strconv.Itoa(count),
			func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(id, render(count, more))}}, nil
			},
			event.WithRegions(id),
		)
		if err != nil {
			return nil, err
		}
		mux.Handle(ep.Path(), app.EventHandler(ep))
		next = ep.Binding()
	}
	node := antgo.Region(id, render(page, next))
	if !auto {
		return node, nil
	}
	return element.New(
		"div",
		element.Props{
			ID: "list-infinite-container",
			Style: semantic.Style{
				"height":   "400px",
				"overflow": "auto",
				"padding":  "0 16px",
				"border":   "1px solid var(--ant-color-border-secondary)",
			},
		},
		node,
	), nil
}

// Demo: loadmore
func Loadmore(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return feed(mux, app, "list-load-more", 3, false)
}

// Demo: infinite-load
func InfiniteLoad(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return feed(mux, app, "list-scroll-more", 10, true)
}

// Demo: virtual-list
func VirtualList() templ.Component {
	return list.New(
		list.Props[string]{},
		listy.New(listy.Props[string]{
			Height:  option.Some(400.0),
			Virtual: option.Some(true),
			Items:   people(100),
			RowKey:  func(_ string, i int) any { return i },
			ItemRender: func(_ context.Context, name string, i int) (content.Node, error) {
				return content.View(list.Item(list.ItemProps{}, meta(name, fmt.Sprintf("user.%d@example.com", i)), antgo.Text("Content"))), nil
			},
		}),
	)
}

func link(label string) templ.Component {
	return element.New("a", element.Props{Attrs: templ.Attributes{"href": "#"}}, antgo.Text(label))
}
