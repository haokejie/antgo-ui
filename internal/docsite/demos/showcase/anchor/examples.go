package anchordemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/anchor"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"strconv"
)

func parts(id string, p anchor.Props) templ.Component {
	var blocks []templ.Component
	for i, bg := range []string{"#ff000014", "#00ff0014", "#0000ff14"} {
		label := fmt.Sprintf("Part %d", i+1)
		target := id + "-" + strconv.Itoa(i+1)
		p.Items = append(p.Items, anchor.Item{Key: key.String(target), Href: "#" + target, Title: label})
		blocks = append(
			blocks,
			element.New(
				"div",
				element.Props{ID: target, Style: semantic.Style{"height": "300px", "background": bg, "padding": "16px"}},
				antgo.Text(label),
			),
		)
	}
	p.Affix = false
	p.Target = container.Element(id)
	contentPane := element.New("div", element.Props{ID: id, Style: semantic.Style{"height": "300px", "overflow": "auto"}}, blocks...)
	if p.Direction == "horizontal" {
		return antgo.Group(anchor.New(p), contentPane)
	}
	return grid.Row(
		grid.RowProps{},
		grid.Col(grid.ColProps{Span: 16}, contentPane),
		grid.Col(grid.ColProps{Span: 8}, anchor.New(p)),
	)
}

// Demo: basic
func Basic() templ.Component {
	return parts("anchor-parts", anchor.Props{})
}

// Demo: horizontal
func Horizontal() templ.Component {
	return parts("anchor-horizontal", anchor.Props{Direction: "horizontal"})
}

// Demo: replace
func Replace() templ.Component {
	return parts("anchor-replace", anchor.Props{Replace: option.Some(true)})
}

// Demo: targetOffset
func TargetOffset() templ.Component {
	return parts("anchor-offset", anchor.Props{TargetOffset: option.Some(90.0)})
}

func links() []anchor.Item {
	return []anchor.Item{
		{Key: key.String("1"), Href: "#anchor-demo-basic", Title: "Basic demo"},
		{Key: key.String("2"), Href: "#anchor-demo-static", Title: "Static demo"},
		{
			Key:   key.String("3"),
			Href:  "#api",
			Title: "API",
			Children: []anchor.Item{
				{Key: key.String("4"), Href: "#anchor-props", Title: "Anchor Props"},
				{Key: key.String("5"), Href: "#anchor-type-linkprops", Title: "Link Props"},
			},
		},
	}
}

// Demo: static
func Static() templ.Component {
	return anchor.New(anchor.Props{Affix: false, Items: links()})
}

// Demo: customizeHighlight
func CustomizeHighlight() templ.Component {
	return anchor.New(anchor.Props{Affix: false, Items: links(), GetCurrentAnchor: expr.Literal("#anchor-demo-static")})
}

// Demo: onClick
func OnClick(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	action, err := update(mux, app, "anchor-click", "anchor-clicked", func(e anchor.Click) templ.Component { return antgo.Text(e.Href) })
	if err != nil {
		return nil, err
	}
	return antgo.Group(
		anchor.New(anchor.Props{Affix: false, Items: links(), ClickOptions: anchor.ClickOptions{PreventDefault: true}, OnClick: action}),
		antgo.Region("anchor-clicked"),
	), nil
}

// Demo: onChange
func OnChange(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	action, err := update(mux, app, "anchor-change", "anchor-active", func(href string) templ.Component { return antgo.Text(href) })
	if err != nil {
		return nil, err
	}
	return antgo.Group(anchor.New(anchor.Props{Affix: false, Items: links(), OnChange: action}), antgo.Region("anchor-active")), nil
}

// Demo: style-class
func StyleClass() templ.Component {
	return parts(
		"anchor-semantic",
		anchor.Props{
			Direction: "vertical",
			Replace:   option.Some(true),
			ClassNames: semantic.ClassNames{
				"root":      "demo-anchor-root",
				"item":      "demo-anchor-item",
				"itemTitle": "demo-anchor-title",
				"indicator": "demo-anchor-indicator",
			},
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				if info.Props.(anchor.Props).Direction == "vertical" {
					return semantic.Slots{Styles: semantic.Styles{"root": {"background-color": "rgba(255,251,230,.5)", "height": "300px"}}}
				}
				return semantic.Slots{}
			},
		},
	)
}

func update[E any](mux *http.ServeMux, app *antgo.App, path, id string, render func(E) templ.Component) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E](
		"/actions/showcase/"+path,
		func(_ context.Context, e E) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(e))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
