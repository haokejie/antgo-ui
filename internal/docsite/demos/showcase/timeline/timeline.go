package timelinedemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/timeline"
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

func events() []timeline.Item {
	return []timeline.Item{
		{Content: content.Text("Create a services site 2015-09-01")},
		{Content: content.Text("Solve initial network problems 2015-09-01")},
		{Content: content.Text("Technical testing 2015-09-01")},
		{Content: content.Text("Network problems being solved 2015-09-01")},
	}
}

// Demo: basic
func Basic() templ.Component {
	return timeline.New(timeline.Props{Items: events()})
}

// Demo: variant
func Variant() templ.Component {
	return timeline.New(timeline.Props{Items: events(), Variant: config.Filled})
}

// Demo: pending
func Pending(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "timeline-pending-order"
	items := events()
	items[3] = timeline.Item{Loading: true, Content: content.Text("Recording...")}
	var reverse, restore event.Binding[button.Click]
	render := func(reversed bool) templ.Component {
		click := reverse
		if reversed {
			click = restore
		}
		return antgo.Group(
			timeline.New(timeline.Props{Items: items, Reverse: reversed}),
			button.New(button.Props{Type: button.Primary, OnClick: click}, antgo.Text("Toggle Reverse")),
		)
	}
	for _, reversed := range []bool{true, false} {
		toggle, err := event.NewEndpoint[button.Click](
			"/actions/timeline/"+strconv.FormatBool(reversed),
			func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(id, render(reversed))}}, nil
			},
			event.WithRegions(id),
		)
		if err != nil {
			return nil, err
		}
		mux.Handle(toggle.Path(), app.EventHandler(toggle))
		if reversed {
			reverse = toggle.Binding()
		} else {
			restore = toggle.Binding()
		}
	}
	return antgo.Region(id, render(false)), nil
}

// Demo: alternate
func Alternate() templ.Component {
	items := events()
	items = append(items, items[0], items[2])
	items[1].Color = "green"
	items[2] = timeline.Item{
		Icon:    content.Text("◷"),
		Content: content.Text("Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium, totam rem aperiam, eaque ipsa quae ab illo inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo."),
	}
	items[3].Color = "red"
	items[5].Icon = content.Text("◷")
	return timeline.New(timeline.Props{Items: items, Mode: timeline.Alternate})
}

// Demo: horizontal
func Horizontal() templ.Component {
	sample := func(mode timeline.Mode) templ.Component {
		return timeline.New(timeline.Props{
			Mode:        mode,
			Orientation: timeline.Horizontal,
			Items: []timeline.Item{
				{Content: content.Text("Init")},
				{Content: content.Text("Start")},
				{Content: content.Text("Pending")},
				{Content: content.Text("Complete")},
			},
		})
	}
	return antgo.Group(
		sample(timeline.Start),
		divider.New(divider.Props{}),
		sample(timeline.End),
		divider.New(divider.Props{}),
		sample(timeline.Alternate),
	)
}

// Demo: custom
func Custom() templ.Component {
	items := events()
	items[2].Color = "red"
	items[2].Icon = content.View(element.New(
		"span",
		element.Props{Style: semantic.Style{"font-size": "20px", "background": "var(--ant-color-bg-container)"}},
		antgo.Text("◷"),
	))
	return timeline.New(timeline.Props{Items: items})
}

// Demo: end
func End() templ.Component {
	items := events()
	items[2].Color = "red"
	items[2].Icon = content.Text("◷")
	return timeline.New(timeline.Props{Items: items, Mode: timeline.End})
}

func dated() []timeline.Item {
	return []timeline.Item{
		{Title: content.Text("2015-09-01"), Content: content.Text("Create a services")},
		{Title: content.Text("2015-09-01 09:12:11"), Content: content.Text("Solve initial network problems")},
		{Content: content.Text("Technical testing")},
		{Title: content.Text("2015-09-01 09:12:11"), Content: content.Text("Network problems being solved")},
	}
}

// Demo: title
func Title(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return selectPreview(
		mux,
		app,
		"timeline-title-mode",
		[]string{"Start", "End", "Alternate"},
		func(mode string) templ.Component {
			return timeline.New(timeline.Props{Mode: timeline.Mode(strings.ToLower(mode)), Items: dated()})
		},
	)
}

// Demo: title-span
func TitleSpan() templ.Component {
	items := dated()
	items[0].Title = content.Text("05:10")
	items[1].Title = content.Text("09:03")
	items[3].Title = content.Text("11:28")
	return stack(
		antgo.Text("titleSpan = 100px"),
		timeline.New(timeline.Props{Items: items, TitleSpan: "100px"}),
		antgo.Text("titleSpan = 25%"),
		timeline.New(timeline.Props{Items: items, TitleSpan: "25%"}),
		antgo.Text("titleSpan = 18, mode = end"),
		timeline.New(timeline.Props{Items: items, TitleSpan: 18, Mode: timeline.End}),
	)
}

// Demo: semantic
func Semantic() templ.Component {
	items := events()
	items[1].Styles = semantic.Styles{"root": {"height": "100px"}, "rail": {"border-style": "dashed"}}
	wait := timeline.Item{
		Content: content.Text("...for a long time..."),
		Styles:  semantic.Styles{"root": {"height": "100px"}, "rail": {"border-style": "dashed"}, "content": {"opacity": "0.45"}},
	}
	return timeline.New(timeline.Props{Items: slices.Insert(items, 2, wait)})
}

// Demo: style-class
func StyleClass() templ.Component {
	items := dated()[:3]
	items[0].Content = content.Text("Create a services site")
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(timeline.Props).Orientation == timeline.Vertical {
			return semantic.Slots{Styles: semantic.Styles{"root": {"padding": "10px 6px", "border": "1px solid #A294F9"}, "itemIcon": {"border-color": "#A294F9"}}}
		}
		return semantic.Slots{}
	}
	return stack(
		timeline.New(timeline.Props{
			Orientation: timeline.Horizontal,
			Items:       items,
			Styles:      semantic.Styles{"root": {"padding": "8px", "border-radius": "4px"}, "itemIcon": {"border-color": "#1890ff"}},
		}),
		timeline.New(timeline.Props{Orientation: timeline.Vertical, Items: items, ResolveSemantic: resolve}),
	)
}

func selectPreview(mux *http.ServeMux, app *antgo.App, id string, labels []string, render func(string) templ.Component) (templ.Component, error) {
	var options []radio.GroupOption[string]
	for _, label := range labels {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
	}
	change, err := event.NewEndpoint[radio.GroupChange[string]](
		"/actions/showcase/"+id,
		func(_ context.Context, e radio.GroupChange[string]) (event.Result, error) {
			if e.Value == nil || !slices.Contains(labels, *e.Value) {
				return event.Result{}, errors.New("invalid option")
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(*e.Value))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return stack(
		radio.Group(radio.GroupProps[string]{
			OptionType:   radio.ButtonOption,
			DefaultValue: option.Some(&labels[0]),
			Options:      options,
			OnChange:     change.Binding(),
		}),
		antgo.Region(id, render(labels[0])),
	), nil
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}
