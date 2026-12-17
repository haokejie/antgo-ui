package collapsedemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/collapse"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strings"
)

const description = "A dog is a type of domesticated animal. Known for its loyalty and faithfulness, it can be found as a welcome guest in many households across the world."

func panels() []collapse.Item {
	var items []collapse.Item
	for _, id := range []string{"1", "2", "3"} {
		items = append(
			items,
			collapse.Item{
				Key:   key.String(id),
				Label: content.Text("This is panel header " + id),
				Body:  content.View(element.New("p", element.Props{}, antgo.Text(description))),
			},
		)
	}
	return items
}

// Demo: basic
func Basic() templ.Component {
	return collapse.New(collapse.Props{DefaultActiveKey: "1", Items: panels()})
}

// Demo: size
func Size() templ.Component {
	var blocks []templ.Component
	for _, name := range []string{"Medium", "Small", "Large"} {
		size := strings.ToLower(name)
		blocks = append(
			blocks,
			divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text(name+" Size")),
			collapse.New(collapse.Props{
				Size: config.Size(size),
				Items: []collapse.Item{{
					Key:   key.String("1"),
					Label: content.Text("This is " + size + " size panel header"),
					Body:  content.Text(description),
				}},
			}),
		)
	}
	return antgo.Group(blocks...)
}

// Demo: accordion
func Accordion() templ.Component {
	return collapse.New(collapse.Props{Accordion: true, Items: panels()})
}

// Demo: mix
func Mix() templ.Component {
	items := panels()
	items[0].Body = content.View(collapse.New(collapse.Props{
		DefaultActiveKey: "1",
		Items:            []collapse.Item{{Key: key.String("1"), Label: content.Text("This is panel nest panel"), Body: content.Text(description)}},
	}))
	return collapse.New(collapse.Props{DefaultActiveKey: "1", Items: items})
}

// Demo: borderless
func Borderless() templ.Component {
	items := panels()
	for i := range items {
		items[i].Body = content.View(element.New("p", element.Props{Style: semantic.Style{"padding-inline-start": "24px"}}, antgo.Text(description)))
	}
	return collapse.New(collapse.Props{Bordered: option.Some(false), DefaultActiveKey: "1", Items: items})
}

// Demo: custom
func Custom() templ.Component {
	items := panels()
	for i := range items {
		items[i].Style = semantic.Style{
			"margin-bottom": "24px",
			"background":    "var(--ant-color-fill-alter)",
			"border-radius": "var(--ant-border-radius-lg)",
			"border":        "none",
		}
	}
	return collapse.New(collapse.Props{
		Items:            items,
		DefaultActiveKey: "1",
		Bordered:         option.Some(false),
		Style:            semantic.Style{"background": "var(--ant-color-bg-container)"},
		ExpandIcon: func(info collapse.ExpandIconInfo) content.Node {
			if info.IsActive {
				return content.Text("▼")
			}
			return content.Text("▶")
		},
	})
}

// Demo: icon
func Icon() templ.Component {
	items := panels()[:2]
	items[0].Label = content.Text("☺ Panel with an Ant Design icon")
	items[1].Label = content.View(antgo.Group(
		templ.Raw(`<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 3v18h18M7 14l4-4 3 3 5-6"/></svg>`),
		antgo.Text(" Panel with a third-party icon"),
	))
	return collapse.New(collapse.Props{Items: items, DefaultActiveKey: "1"})
}

// Demo: noarrow
func Noarrow() templ.Component {
	items := panels()[:2]
	items[0].Label = content.Text("This is panel header with arrow icon")
	items[1].Label = content.Text("This is panel header with no arrow icon")
	items[1].ShowArrow = option.Some(false)
	return collapse.New(collapse.Props{Items: items, DefaultActiveKey: "1"})
}

// Demo: extra
func Extra(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "collapse-icon-position"
	active := state.New("collapse-extra-active", []string{"1"})
	placement := selectbox.NewRef("collapse-extra-placement")
	render := func(side collapse.Placement) templ.Component {
		items := panels()
		for i := range items {
			items[i].Extra = content.View(element.New("button", element.Props{
				Attrs:  templ.Attributes{"type": "button", "aria-label": "Expand Icon Placement"},
				Style:  semantic.Style{"background": "transparent", "border": "0", "color": "inherit", "cursor": "pointer"},
				Events: event.DOMEvents{{Type: "click", StopPropagation: true, Binding: event.Do[event.DOMEvent](placement.Focus())}},
			}, antgo.Text("⚙")))
		}
		return collapse.New(collapse.Props{
			Items:               items,
			BindActiveKey:       state.Bind(active),
			ExpandIconPlacement: side,
		})
	}
	change, err := event.NewEndpoint[selectbox.Change[*string]]("/actions/showcase/"+id, func(_ context.Context, e selectbox.Change[*string]) (event.Result, error) {
		if e.Value == nil || (*e.Value != "start" && *e.Value != "end") {
			return event.Result{}, errors.New("invalid icon placement")
		}
		return event.Result{Fragments: []event.Fragment{event.Replace(id, render(collapse.Placement(*e.Value)))}}, nil
	}, event.WithRegions(id))
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return stack(
		antgo.Region(id, render(collapse.Start)),
		flex.New(flex.Props{Gap: 8, Align: "center", Wrap: true}, antgo.Text("Expand Icon Placement:"),
			selectbox.New(selectbox.Props[*string]{
				Ref: placement, DefaultValue: option.Some(new("start")), OnChange: change.Binding(),
				Options: []selectbox.Option{{Value: "start", Label: content.Text("start")}, {Value: "end", Label: content.Text("end")}},
				Style:   semantic.Style{"width": "100px"},
			}),
		),
	), nil
}

// Demo: ghost
func Ghost() templ.Component {
	return collapse.New(collapse.Props{Ghost: true, DefaultActiveKey: "1", Items: panels()})
}

// Demo: collapsible
func Collapsible() templ.Component {
	example := func(mode collapse.Collapsible, label string) templ.Component {
		p := collapse.Props{
			Collapsible: mode,
			Items:       []collapse.Item{{Key: key.String("1"), Label: content.Text(label), Body: content.Text(description)}},
		}
		if mode != collapse.Disabled {
			p.DefaultActiveKey = "1"
		}
		return collapse.New(p)
	}
	return stack(
		example(collapse.Header, "This panel can be collapsed by clicking text or icon"),
		example(collapse.Icon, "This panel can only be collapsed by clicking icon"),
		example(collapse.Disabled, "This panel can't be collapsed"),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	styles := func(border, background, header string) semantic.Styles {
		return semantic.Styles{
			"root":   {"border": "1px solid " + border, "background-color": background, "border-radius": "8px"},
			"header": {"background-color": header, "padding": "12px 16px", "color": "#141414"},
		}
	}
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(collapse.Props).Size == config.Large {
			return semantic.Slots{Styles: styles("#696FC7", "#fff", "#F5EFFF")}
		}
		return semantic.Slots{}
	}
	return stack(
		collapse.New(collapse.Props{Items: panels(), DefaultActiveKey: "1", Styles: styles("#e0e0e0", "#fafafa", "#f0f0f0")}),
		collapse.New(collapse.Props{Items: panels(), DefaultActiveKey: "2", Size: config.Large, ResolveSemantic: resolve}),
	)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}
