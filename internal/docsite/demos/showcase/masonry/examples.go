package masonrydemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/image"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/masonry"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"strconv"
	"strings"
)

func cards(heights ...int) []masonry.Item[int] {
	var items []masonry.Item[int]
	for i, h := range heights {
		items = append(
			items,
			masonry.Item[int]{
				Key:  key.String(fmt.Sprintf("item-%d", i)),
				Data: h,
				Children: content.View(card.New(
					card.Props{Size: "small", Style: semantic.Style{"height": fmt.Sprintf("%dpx", h)}},
					antgo.Text(strconv.Itoa(i+1)),
				)),
			},
		)
	}
	return items
}

// Demo: basic
func Basic() templ.Component {
	items := cards(150, 50, 90, 70, 110, 150, 130, 80, 50, 90, 100, 150, 60, 50, 80)
	items[4].Children = content.View(card.New(
		card.Props{
			Size:  "small",
			Cover: content.View(image.New(image.Props{Src: "/static/card-cover.svg", Width: "100%", Alt: option.Some("山峦插画"), Preview: false})),
		},
		card.Meta(card.MetaProps{Title: content.Text("I'm Special"), Description: content.Text("Let's have a meal")}),
	))
	return masonry.New(masonry.Props[int]{Columns: 4, Gutter: 16, Items: items})
}

// Demo: responsive
func Responsive() templ.Component {
	return masonry.New(masonry.Props[int]{
		Columns: map[string]float64{"xs": 1, "sm": 2, "md": 3, "lg": 4},
		Gutter:  map[string]float64{"xs": 8, "sm": 12, "md": 16},
		Items:   cards(120, 55, 85, 160, 95, 140, 75, 110, 65, 130, 90, 145, 55, 100, 80),
	})
}

// Demo: image
func Image() templ.Component {
	photos := []string{
		"/static/card-cover.svg",
		"/static/home/hero.webp",
		"/static/home/mark.webp",
		"/static/empty-illustration.svg",
		"/static/covers/avatar.svg",
		"/static/covers/card.svg",
		"/static/covers/calendar.svg",
		"/static/covers/switch.svg",
		"/static/covers/flex.svg",
		"/static/covers/carousel.svg",
		"/static/covers/input.svg",
		"/static/covers/button.svg",
		"/static/covers/image.svg",
		"/static/covers/grid.svg",
		"/static/covers/progress.svg",
		"/static/covers/result.svg",
	}
	var items []masonry.Item[string]
	for _, url := range photos {
		items = append(
			items,
			masonry.Item[string]{
				Key:      key.String(url),
				Data:     url,
				Children: content.View(image.New(image.Props{Src: url, Width: "100%", Alt: option.Some("Ant Design"), Preview: false})),
			},
		)
	}
	return masonry.New(masonry.Props[string]{Columns: 4, Gutter: 16, Fresh: true, Items: items})
}

// Demo: dynamic
func Dynamic(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "masonry-list"
	const initial = "1,2,3,4,5,6,7,8,9,10,11,12,13,14,15"
	heights := []int{150, 50, 90, 70, 110, 150, 130, 80, 50, 90, 100, 150, 70, 50, 80}
	render := func(ids string) templ.Component {
		var items []masonry.Item[int]
		for _, label := range strings.FieldsFunc(ids, func(c rune) bool { return c == ',' }) {
			n, err := strconv.Atoi(label)
			if err != nil || n < 1 || len(items) >= 100 {
				return antgo.Text("Invalid item list")
			}
			height := heights[(n-1)%len(heights)]
			remove := button.New(
				button.Props{
					Class: "showcase-remove",
					Size:  "small",
					Attrs: templ.Attributes{"data-number": label, "aria-label": "Remove " + label},
					Style: semantic.Style{"position": "absolute", "right": "8px", "top": "8px"},
				},
				icons.CloseOutlined(),
			)
			items = append(
				items,
				masonry.Item[int]{
					Key:  key.String(label),
					Data: height,
					Children: content.View(card.New(
						card.Props{Size: "small", Style: semantic.Style{"height": fmt.Sprintf("%dpx", height)}},
						antgo.Text(label),
						remove,
					)),
				},
			)
		}
		return masonry.New(masonry.Props[int]{Columns: 4, Gutter: 16, Items: items})
	}
	change, err := update(mux, app, id, id, func(e input.Change) templ.Component { return render(e.Value) })
	if err != nil {
		return nil, err
	}
	return flex.New(
		flex.Props{Class: "showcase-masonry", Orientation: flex.Vertical, Gap: 16},
		input.New(input.Props{
			ID:           "masonry-items",
			DefaultValue: option.Some(initial),
			OnChange:     change,
			Style:        semantic.Style{"display": "none"},
		}),
		antgo.Region(id, render(initial)),
		button.New(button.Props{Class: "showcase-add", Block: true}, antgo.Text("Add Item")),
	), nil
}

// Demo: style-class
func StyleClass() templ.Component {
	items := cards(120, 80, 100, 60, 140, 90, 110, 70)
	return antgo.Group(
		typography.Title(typography.TitleProps{Level: option.Some(4.0)}, antgo.Text("classNames and styles Object")),
		masonry.New(masonry.Props[int]{
			Columns: 4,
			Gutter:  16,
			Items:   items,
			Styles: semantic.Styles{
				"root": {"border-radius": "12px", "padding": "20px", "background-color": "rgba(250,250,250,.5)"},
				"item": {"transform": "scale(.98)", "border": "1px solid #ccc"},
			},
		}),
		divider.New(divider.Props{}),
		typography.Title(typography.TitleProps{Level: option.Some(4.0)}, antgo.Text("classNames and styles Function")),
		masonry.New(masonry.Props[int]{
			Columns: 3,
			Gutter:  12,
			Items:   items[:6],
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{
					"root": {"border": "2px solid #1890ff", "padding": "20px", "background-color": "rgba(240,248,255,.6)"},
					"item": {"border": "1px solid #1890ff", "box-shadow": "0 2px 8px rgba(0,0,0,.1)"},
				}}
			},
		}),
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
