package badgedemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"math/rand/v2"
	"net/http"
	"strings"
)

func square(p badge.Props) templ.Component {
	return badge.New(p, avatar.New(avatar.Props{Shape: avatar.Square, Size: "large"}))
}

func clock() badge.Props {
	return badge.Props{
		CountStyle: semantic.Style{"color": "#f5222d", "font-size": "20px"},
		RenderCount: func(a templ.Attributes, _ templ.Component) templ.Component {
			return element.HTML("span")(a, antgo.Text("◷"))
		},
	}
}

// Demo: basic
func Basic() templ.Component {
	return row(
		square(badge.Props{Count: content.Number(5)}),
		square(badge.Props{Count: content.Number(0), ShowZero: option.Some(true)}),
		square(clock()),
	)
}

// Demo: no-wrapper
func NoWrapper(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "badge-standalone"
	counts := func(e switcher.Change) templ.Component {
		if !e.Checked {
			return badge.New(badge.Props{Count: content.Number(0), ShowZero: option.Some(true), Color: option.Some("#faad14")})
		}
		return row(
			badge.New(badge.Props{Count: content.Number(11), ShowZero: option.Some(true), Color: option.Some("#faad14")}),
			badge.New(badge.Props{Count: content.Number(25)}),
			badge.New(clock()),
			badge.New(badge.Props{Count: content.Number(109), Style: semantic.Style{"background-color": "#52c41a"}}),
		)
	}
	change, err := update(mux, app, id, counts)
	if err != nil {
		return nil, err
	}
	return row(
		switcher.New(switcher.Props{
			DefaultChecked: option.Some(true),
			OnChange:       change,
			Attrs:          templ.Attributes{"aria-label": "Show badge counts"},
		}),
		antgo.Region(id, counts(switcher.Change{Checked: true})),
	), nil
}

// Demo: overflow
func Overflow() templ.Component {
	return flex.New(
		flex.Props{Gap: 24, Wrap: true},
		square(badge.Props{Count: content.Number(99)}),
		square(badge.Props{Count: content.Number(100)}),
		square(badge.Props{Count: content.Number(99), OverflowCount: option.Some(10.0)}),
		square(badge.Props{Count: content.Number(1000), OverflowCount: option.Some(999.0)}),
	)
}

// Demo: dot
func Dot() templ.Component {
	dot := badge.Props{Dot: option.Some(true)}
	return row(badge.New(dot, antgo.Text("♧")), badge.New(dot, link("Link something")))
}

// Demo: change
func Change(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	count := state.New("badge-count-value", new(5.0))
	show := state.New("badge-dot-visible", true)
	random, err := event.NewEndpoint[button.Click](
		"/actions/badge/random",
		func(context.Context, button.Click) (event.Result, error) {
			return event.Result{Commands: []event.Command{event.Send(state.Set(count, new(float64(rand.IntN(100)))))}}, nil
		},
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(random.Path(), app.EventHandler(random))
	return stack(
		row(
			square(badge.Props{BindCount: badge.Bind(state.Bind(count))}),
			space.Compact(
				space.CompactProps{},
				inputnumber.New(inputnumber.Props[*float64]{
					Mode:      inputnumber.Spinner,
					Min:       0,
					Precision: option.Some(0.0),
					Bind:      state.Bind(count),
					Attrs:     templ.Attributes{"aria-label": "Count"},
				}),
				button.New(button.Props{OnClick: random.Binding()}, antgo.Text("?")),
			),
		),
		row(
			square(badge.Props{BindDot: state.Bind(show)}),
			switcher.New(switcher.Props{Bind: state.Bind(show), Attrs: templ.Attributes{"aria-label": "Show badge dot"}}),
		),
	), nil
}

// Demo: link
func Link() templ.Component {
	return element.New("a", element.Props{Attrs: templ.Attributes{"href": "#"}}, square(badge.Props{Count: content.Number(5)}))
}

// Demo: offset
func Offset() templ.Component {
	return square(badge.Props{Count: content.Number(5), Offset: &badge.Offset{X: 10, Y: 10}})
}

// Demo: size
func Size() templ.Component {
	return row(
		square(badge.Props{Count: content.Number(5), Size: badge.Medium}),
		square(badge.Props{Count: content.Number(5), Size: badge.Small}),
	)
}

// Demo: status
func Status() templ.Component {
	var dots, labels []templ.Component
	for _, s := range []badge.Status{badge.Success, badge.Error, badge.DefaultStatus, badge.Processing, badge.Warning} {
		dots = append(dots, badge.New(badge.Props{Status: option.Some(s)}))
		label := string(s)
		labels = append(
			labels,
			badge.New(badge.Props{Status: option.Some(s), Text: content.Text(strings.ToUpper(label[:1]) + label[1:])}),
		)
	}
	return stack(row(dots...), stack(labels...))
}

// Demo: colorful
func Colorful() templ.Component {
	group := func(title string, colors ...string) templ.Component {
		nodes := []templ.Component{divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text(title))}
		for _, color := range colors {
			nodes = append(nodes, badge.New(badge.Props{Color: option.Some(color), Text: content.Text(color)}))
		}
		return stack(nodes...)
	}
	return antgo.Group(
		group(
			"Presets",
			"pink",
			"red",
			"yellow",
			"orange",
			"cyan",
			"green",
			"blue",
			"purple",
			"geekblue",
			"magenta",
			"volcano",
			"gold",
			"lime",
		),
		group("Custom", "#f50", "rgb(45, 183, 245)", "hsl(102, 53%, 61%)", "hwb(205 6% 9%)"),
	)
}

// Demo: ribbon
func Ribbon() templ.Component {
	var cards []templ.Component
	for _, color := range []string{"", "pink", "red", "cyan", "green", "purple", "volcano", "magenta"} {
		props := badge.RibbonProps{Text: content.Text("Hippies")}
		if color != "" {
			props.Color = option.Some(color)
		}
		cards = append(
			cards,
			badge.Ribbon(
				props,
				card.New(
					card.Props{Size: card.Small, Title: content.Text("Pushes open the window")},
					antgo.Text("and raises the spyglass."),
				),
			),
		)
	}
	return stack(cards...)
}

// Demo: style-class
func StyleClass() templ.Component {
	styled := func(info semantic.Info) semantic.Slots {
		if info.Props.(badge.Props).Size == badge.Medium {
			return semantic.Slots{Styles: semantic.Styles{"indicator": {"font-size": "14px", "background-color": "#696FC7"}}}
		}
		return semantic.Slots{}
	}
	example := card.New(
		card.Props{Size: card.Small, Title: content.Text("Card with custom ribbon")},
		antgo.Text("This card has a customized ribbon with semantic classNames and styles."),
	)
	ribbon := badge.RibbonProps{
		Text: content.Text("Custom Ribbon"),
		Styles: semantic.Styles{
			"root":      {"width": "400px", "max-width": "100%", "border": "1px solid #d9d9d9", "border-radius": "10px"},
			"indicator": {"box-shadow": "0 2px 4px rgba(0,0,0,0.1)"},
		},
	}
	first := badge.Ribbon(ribbon, example)
	ribbon.Color = option.Some("#696FC7")
	ribbon.ResolveSemantic = func(semantic.Info) semantic.Slots {
		return semantic.Slots{Styles: semantic.Styles{"content": {"font-weight": "700"}}}
	}
	return stack(
		row(
			square(badge.Props{
				Size:   badge.Small,
				Count:  content.Number(5),
				Styles: semantic.Styles{"root": {"border-radius": "8px"}, "indicator": {"font-size": "10px"}},
			}),
			square(badge.Props{Size: badge.Medium, Count: content.Number(5), ResolveSemantic: styled}),
		),
		first,
		badge.Ribbon(ribbon, example),
	)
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
