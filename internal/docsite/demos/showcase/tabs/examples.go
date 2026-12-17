package tabsdemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tabs"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"slices"
	"strconv"
	"strings"
)

func panes(count int) []tabs.Item {
	var items []tabs.Item
	for i := range count {
		id := strconv.Itoa(i + 1)
		items = append(items, tabs.Item{Key: id, Label: content.Text("Tab " + id), Body: content.Text("Content of Tab Pane " + id)})
	}
	return items
}

// Demo: basic
func Basic() templ.Component {
	return tabs.New(tabs.Props{DefaultActiveKey: option.Some("1"), Items: panes(3)})
}

// Demo: disabled
func Disabled() templ.Component {
	items := panes(3)
	items[1].Disabled = true
	return tabs.New(tabs.Props{Items: items})
}

// Demo: centered
func Centered() templ.Component {
	return tabs.New(tabs.Props{Centered: true, Items: panes(3)})
}

// Demo: icon
func Icon() templ.Component {
	items := panes(3)
	for i, icon := range []string{"●", "♟", "♥"} {
		items[i].Icon = content.Text(icon)
	}
	return tabs.New(tabs.Props{DefaultActiveKey: option.Some("2"), Items: items})
}

// Demo: card
func Card() templ.Component {
	return tabs.New(tabs.Props{Type: "card", Items: panes(3)})
}

// Demo: custom-indicator
func CustomIndicator(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(
		mux,
		app,
		"tabs-indicator",
		[]string{"center", "start", "end"},
		func(value string) templ.Component {
			return tabs.New(tabs.Props{
				Items:     panes(3),
				Indicator: &tabs.Indicator{Size: tabs.IndicatorScale{Factor: 1, Offset: -20}, Align: value},
			})
		},
	)
}

// Demo: placement
func Placement(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(
		mux,
		app,
		"tabs-placement",
		[]string{"start", "end", "top", "bottom"},
		func(value string) templ.Component {
			return tabs.New(tabs.Props{Items: panes(3), Placement: tabs.Placement(value)})
		},
	)
}

// Demo: slide
func Slide(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(
		mux,
		app,
		"tabs-slide",
		[]string{"Horizontal", "Vertical"},
		func(value string) templ.Component {
			position := tabs.Top
			if value == "Vertical" {
				position = tabs.Start
			}
			items := panes(30)
			items[28].Disabled = true
			return tabs.New(tabs.Props{Items: items, Placement: position, Style: semantic.Style{"height": "220px"}})
		},
	)
}

// Demo: extra
func Extra(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type options struct {
		Left  bool `json:"left"`
		Right bool `json:"right"`
	}
	const id = "tabs-extra"
	initial := options{Left: true, Right: true}
	preview := func(v options) templ.Component {
		var extra tabs.Extra
		if v.Left {
			extra.Left = content.View(button.New(button.Props{}, antgo.Text("Left Extra Action")))
		}
		if v.Right {
			extra.Right = content.View(button.New(button.Props{}, antgo.Text("Right Extra Action")))
		}
		return antgo.Group(
			tabs.New(tabs.Props{Items: panes(3), ExtraContent: content.View(button.New(button.Props{}, antgo.Text("Extra Action")))}),
			divider.New(divider.Props{}),
			tabs.New(tabs.Props{Items: panes(3), Extra: extra}),
		)
	}
	change, err := event.NewEndpoint[form.ValuesChange](
		"/actions/showcase/"+id,
		func(_ context.Context, e form.ValuesChange) (event.Result, error) {
			var values options
			if err := e.AllValues.Decode(&values); err != nil {
				return event.Result{}, err
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, preview(values))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return antgo.Group(
		form.New(
			form.Props[options]{
				Layout:         "vertical",
				Ref:            form.NewRef(id+"-controls", option.Some(initial)),
				OnValuesChange: change.Binding(),
			},
			form.Item(form.ItemProps{Name: form.Path("left"), Label: "Left"}, switcher.New(switcher.Props{})),
			form.Item(form.ItemProps{Name: form.Path("right"), Label: "Right"}, switcher.New(switcher.Props{})),
		),
		antgo.Region(id, preview(initial)),
	), nil
}

// Demo: size
func Size(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return editable(mux, app, "tabs-size-editable", false, false)
}

// Demo: popupRender-Search
func PopupRenderSearch() templ.Component {
	return tabs.New(tabs.Props{
		Items: panes(30),
		More: &tabs.More{
			Trigger:   []string{"click"},
			Placement: "bottomLeft",
			PopupRenderWithInfo: func(info tabs.PopupRenderInfo) content.Node {
				return content.View(element.New(
					"div",
					element.Props{Style: semantic.Style{
						"background": "var(--ant-color-bg-container)",
						"width":      "200px",
						"box-shadow": "var(--ant-box-shadow)",
						"padding":    "8px",
					}},
					info.Search(input.New(input.Props{Placeholder: "Search tabs", AllowClear: true})),
					info.Origin,
					info.Empty(antgo.Text("No results")),
				))
			},
		},
	})
}

// Demo: custom-tab-bar
func CustomTabBar() templ.Component {
	return tabs.New(tabs.Props{
		Items: panes(3),
		RenderTabBar: func(info tabs.TabBarInfo) templ.Component {
			return element.New(
				"div",
				element.Props{Style: semantic.Style{"position": "sticky", "top": "0", "z-index": "1", "background": "var(--ant-color-bg-container)"}},
				info.Default,
			)
		},
	})
}

func editable(mux *http.ServeMux, app *antgo.App, id string, custom, drag bool) (templ.Component, error) {
	withSizes := id == "tabs-size-editable"
	initial := "small|1|1,2,3"
	if custom {
		initial = "small|1|1,2"
	}

	render := func(data string) templ.Component {
		parts := strings.Split(data, "|")
		if len(parts) != 3 || !slices.Contains([]string{"small", "medium", "large"}, parts[0]) {
			return antgo.Text("Invalid tab options")
		}
		size, active := config.Size(parts[0]), parts[1]
		var items []tabs.Item
		for _, label := range strings.FieldsFunc(parts[2], func(c rune) bool { return c == ',' }) {
			n, err := strconv.Atoi(label)
			if err != nil || n < 1 || len(items) >= 100 {
				return antgo.Text("Invalid tab list")
			}
			item := tabs.Item{
				Key:      label,
				Label:    content.Text("Tab " + label),
				Body:     content.Text("Content of Tab " + label),
				Closable: option.Some(custom || withSizes || n != 3),
			}
			if n > 3 {
				item.Label = content.Text("New Tab")
				item.Body = content.Text("Content of new Tab")
			}
			items = append(items, item)
		}
		p := tabs.Props{Items: items, Type: "editable-card", HideAdd: custom}
		if drag {
			p.Type = "line"
			p.RenderTabBar = func(info tabs.TabBarInfo) templ.Component {
				return element.New("div", element.Props{Class: "showcase-sort-tabs"}, info.Default)
			}
		}
		if active != "" {
			p.DefaultActiveKey = option.Some(active)
		}
		if withSizes {
			p.Size = size
			return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "large"},
				tabs.New(tabs.Props{Type: "line", Items: panes(3), Size: size}),
				tabs.New(tabs.Props{Type: "card", Items: panes(3), Size: size}),
				tabs.New(p))
		}
		return tabs.New(p)
	}
	change, err := update(mux, app, id, id, func(e input.Change) templ.Component { return render(e.Value) })
	if err != nil {
		return nil, err
	}
	var controls []templ.Component
	if withSizes {
		controls = append(controls, segmented.New(segmented.Props[string]{
			Class: "showcase-tabs-size", DefaultValue: option.Some("small"),
			Options: []segmented.Option[string]{
				{Value: "small", Label: content.Text("Small")},
				{Value: "medium", Label: content.Text("Medium")},
				{Value: "large", Label: content.Text("Large")},
			}, Style: semantic.Style{"margin-bottom": "16px"},
		}))
	}
	if custom {
		controls = append(controls, button.New(button.Props{Class: "showcase-add-tab"}, antgo.Text("ADD")))
	}
	return element.New(
		"div",
		element.Props{Class: "showcase-tabs", Attrs: templ.Attributes{"data-previous": !custom && !withSizes}},
		input.New(input.Props{Style: semantic.Style{"display": "none"}, DefaultValue: option.Some(initial), OnChange: change}),
		antgo.Group(controls...),
		antgo.Region(id, render(initial)),
	), nil
}

// Demo: editable-card
func EditableCard(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return editable(mux, app, "tabs-editable-example", false, false)
}

// Demo: custom-add-trigger
func CustomAddTrigger(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return editable(mux, app, "tabs-add-example", true, false)
}

// Demo: custom-tab-bar-node
func CustomTabBarNode(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return editable(mux, app, "tabs-sort-example", false, true)
}

// Demo: style-class
func StyleClass() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		tabs.New(tabs.Props{
			Items:  panes(3),
			Styles: semantic.Styles{"item": {"border-radius": "8px", "padding": "8px 16px", "background-color": "rgba(22,119,255,.08)"}},
		}),
		tabs.New(tabs.Props{
			Items:     panes(3),
			Type:      "card",
			Placement: "start",
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{"item": {"font-weight": "600", "color": "#1677ff"}}}
			},
		}),
	)
}

func choose(mux *http.ServeMux, app *antgo.App, id string, choices []string, render func(string) templ.Component) (templ.Component, error) {
	var options []segmented.Option[string]
	for _, label := range choices {
		options = append(options, segmented.Option[string]{Label: content.Text(label), Value: label})
	}
	change, err := event.NewEndpoint[string](
		"/actions/showcase/"+id,
		func(_ context.Context, value string) (event.Result, error) {
			if !slices.Contains(choices, value) {
				return event.Result{}, errors.New("unknown option")
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(value))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		segmented.New(segmented.Props[string]{
			Options:  options,
			OnChange: change.Binding(),
			Style:    semantic.Style{"max-width": "100%", "overflow-x": "auto"},
		}),
		antgo.Region(id, render(choices[0])),
	), nil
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
