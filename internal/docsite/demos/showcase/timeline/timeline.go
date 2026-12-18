package timelinedemo

import (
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
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"slices"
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
func Pending() templ.Component {
	reversed := state.New("timeline-pending-order", false)
	items := events()
	items[3] = timeline.Item{Loading: true, Content: content.Text("Recording...")}
	return antgo.Group(
		antgo.ShowWhen(state.Not(reversed), timeline.New(timeline.Props{Items: items})),
		antgo.ShowWhen(state.Truth(reversed), timeline.New(timeline.Props{Items: items, Reverse: true})),
		button.New(button.Props{ID: "timeline-reverse-button", Type: button.Primary, OnClick: event.Do[button.Click](state.Toggle(reversed))}, antgo.Text("Toggle Reverse")))
}

// Demo: alternate
func Alternate() templ.Component {
	items := events()
	items = append(items, items[0], items[2])
	items[1].Color = "green"
	items[2] = timeline.Item{
		Icon:    content.View(icons.ClockCircleOutlined()),
		Content: content.Text("Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium, totam rem aperiam, eaque ipsa quae ab illo inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo."),
	}
	items[3].Color = "red"
	items[5].Icon = content.View(icons.ClockCircleOutlined())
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
		icons.ClockCircleOutlined(),
	))
	return timeline.New(timeline.Props{Items: items})
}

// Demo: end
func End() templ.Component {
	items := events()
	items[2].Color = "red"
	items[2].Icon = content.View(icons.ClockCircleOutlined())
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
func Title() templ.Component {
	return selectPreview(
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

func selectPreview(id string, labels []string, render func(string) templ.Component) templ.Component {
	selected := state.New(id, &labels[0])
	var options []radio.GroupOption[string]
	var branches []templ.Component
	for _, label := range labels {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
		branches = append(branches, antgo.ShowWhen(state.Is(selected, &label), render(label)))
	}
	return stack(radio.Group(radio.GroupProps[string]{Bind: state.Bind(selected), Options: options}), antgo.Group(branches...))
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}
