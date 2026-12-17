package carddemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/image"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tabs"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
)

func example(p card.Props) templ.Component {
	p.Style = semantic.Style{"width": "300px", "max-width": "100%"}
	text := element.New("p", element.Props{}, antgo.Text("Card content"))
	return card.New(p, text, text, text)
}

// Demo: basic
func Basic() templ.Component {
	return stack(
		example(card.Props{Title: content.Text("Default size card"), Extra: content.View(link("More"))}),
		example(card.Props{Title: content.Text("Small size card"), Size: card.Small, Extra: content.View(link("More"))}),
	)
}

// Demo: border-less
func BorderLess() templ.Component {
	return element.New(
		"div",
		element.Props{Style: semantic.Style{"background": "var(--ant-color-fill-alter)", "padding": "24px"}},
		example(card.Props{Title: content.Text("Card title"), Variant: card.Borderless}),
	)
}

// Demo: simple
func Simple() templ.Component {
	return example(card.Props{})
}

func cover(src string) content.Node {
	return content.View(image.New(image.Props{Src: src, Alt: option.Some("example"), Width: "100%", Preview: false}))
}

// Demo: flexible-content
func FlexibleContent() templ.Component {
	return card.New(
		card.Props{
			Hoverable: true,
			Variant:   card.Borderless,
			Style:     semantic.Style{"width": "240px", "max-width": "100%"},
			Cover:     cover("/static/docs/samples/landscape.svg"),
		},
		card.Meta(card.MetaProps{Title: content.Text("Europe Street beat"), Description: content.Text("www.instagram.com")}),
	)
}

// Demo: in-column
func InColumn() templ.Component {
	col := grid.Col(
		grid.ColProps{XS: 24, SM: 8},
		card.New(card.Props{Variant: card.Borderless, Title: content.Text("Card title")}, antgo.Text("Card content")),
	)
	return grid.Row(
		grid.RowProps{Gutter: 16, Style: semantic.Style{"background": "var(--ant-color-fill-alter)", "padding": "24px"}},
		col,
		col,
		col,
	)
}

func portrait() content.Node {
	return content.View(avatar.New(avatar.Props{Src: content.Text("/static/docs/samples/avatar.svg")}))
}

// Demo: loading
func Loading(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "card-loading-preview"
	render := func(e switcher.Change) templ.Component {
		text := element.New("p", element.Props{}, antgo.Text("This is the description"))
		item := card.New(
			card.Props{
				Loading: !e.Checked,
				Actions: []content.Node{content.Text("✎"), content.Text("⚙"), content.Text("•••")},
				Style:   semantic.Style{"width": "300px", "max-width": "100%"},
			},
			card.Meta(card.MetaProps{Avatar: portrait(), Title: content.Text("Card title"), Description: content.View(antgo.Group(text, text))}),
		)
		return stack(item, item)
	}
	change, err := update(mux, app, id, render)
	if err != nil {
		return nil, err
	}
	return stack(
		switcher.New(switcher.Props{
			OnChange: change,
			Attrs:    templ.Attributes{"aria-label": "Show card content"},
			Style:    semantic.Style{"align-self": "flex-start"},
		}),
		antgo.Region(id, render(switcher.Change{})),
	), nil
}

// Demo: grid-card
func GridCard() templ.Component {
	var cells []templ.Component
	for i := range 7 {
		cells = append(
			cells,
			card.Grid(
				card.GridProps{Hoverable: option.Some(i != 1), Style: semantic.Style{"width": "25%", "text-align": "center"}},
				antgo.Text("Content"),
			),
		)
	}
	return card.New(card.Props{Title: content.Text("Card Title")}, cells...)
}

// Demo: inner
func Inner() templ.Component {
	inner := card.New(
		card.Props{Type: card.Inner, Title: content.Text("Inner Card title"), Extra: content.View(link("More"))},
		antgo.Text("Inner Card content"),
	)
	return card.New(card.Props{Title: content.Text("Card title")}, stack(inner, inner))
}

// Demo: tabs
func Tabs() templ.Component {
	first := []card.TabItem{
		{Key: "tab1", Label: content.Text("tab1"), Body: content.Text("content1")},
		{Key: "tab2", Label: content.Text("tab2"), Body: content.Text("content2")},
	}
	var second []card.TabItem
	for _, label := range []string{"article", "app", "project"} {
		second = append(second, card.TabItem{Key: label, Label: content.Text(label), Body: content.Text(label + " content")})
	}
	return stack(
		card.New(card.Props{Title: content.Text("Card title"), Extra: content.View(link("More")), TabList: first}),
		card.New(card.Props{
			TabList:             second,
			DefaultActiveTabKey: option.Some("app"),
			TabBarExtraContent:  tabs.Extra{Right: content.View(link("More"))},
		}),
	)
}

// Demo: meta
func Meta() templ.Component {
	return card.New(
		card.Props{
			Style:   semantic.Style{"width": "300px", "max-width": "100%"},
			Cover:   cover("/static/card-cover.svg"),
			Actions: []content.Node{content.Text("⚙"), content.Text("✎"), content.Text("•••")},
		},
		card.Meta(card.MetaProps{Avatar: portrait(), Title: content.Text("Card title"), Description: content.Text("This is the description")}),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	p := card.Props{
		Title:   content.Text("Object Card"),
		Extra:   content.View(link("More")),
		Variant: card.Borderless,
		Actions: []content.Node{content.Text("♡"), content.Text("↗"), content.Text("✎")},
		Style:   semantic.Style{"width": "300px", "max-width": "100%"},
		Styles: semantic.Styles{
			"root":  {"box-shadow": "0 2px 8px rgba(0,0,0,0.06)", "border-radius": "8px"},
			"title": {"font-size": "16px", "font-weight": "500"},
		},
	}
	meta := card.MetaProps{Avatar: portrait(), Title: content.Text("Card title"), Description: content.Text("This is the description")}
	object := card.New(p, card.Meta(meta))
	p.Title = content.Text("Function Card")
	p.Variant = card.Outlined
	p.ResolveSemantic = func(info semantic.Info) semantic.Slots {
		if info.Props.(card.Props).Variant == card.Outlined {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border-color": "#696FC7", "box-shadow": "0 2px 8px #A7AAE1"}, "title": {"color": "#A7AAE1"}}}
		}
		return semantic.Slots{}
	}
	meta.Styles = semantic.Styles{"title": {"color": "#A7AAE1"}, "description": {"color": "#A7AAE1"}}
	return row(object, card.New(p, card.Meta(meta)))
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

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Wrap: true, Gap: 16, Align: "center"}, items...)
}

func link(label string) templ.Component {
	return element.New("a", element.Props{Attrs: templ.Attributes{"href": "#"}}, antgo.Text(label))
}
