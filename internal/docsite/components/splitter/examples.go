package splitterdemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/splitter"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

func panel(text string) content.Node {
	return content.View(flex.New(
		flex.Props{Align: "center", Justify: "center", Style: semantic.Style{"height": "100%"}},
		typography.Title(
			typography.TitleProps{Level: option.Some(5.0), BlockProps: typography.BlockProps{Type: "secondary"}},
			antgo.Text(text),
		),
	))
}

func split(p splitter.Props) templ.Component {
	height := "200px"
	if p.Orientation == "vertical" {
		height = "300px"
	}
	p.Style = semantic.Style{"height": height, "box-shadow": "0 0 10px rgba(0,0,0,.1)"}
	return splitter.New(p)
}

// Demo: size
func Size() templ.Component {
	return split(splitter.Props{Items: []splitter.PanelProps{{Content: panel("First"), DefaultSize: "40%", Min: "20%", Max: "70%"}, {Content: panel("Second")}}})
}

// Demo: vertical
func Vertical() templ.Component {
	return split(splitter.Props{
		Orientation: "vertical",
		Items:       []splitter.PanelProps{{Content: panel("First")}, {Content: panel("Second")}},
	})
}

// Demo: multiple
func Multiple() templ.Component {
	return split(splitter.Props{Items: []splitter.PanelProps{
		{Content: panel("Panel 1"), Collapsible: true},
		{Content: panel("Panel 2"), Collapsible: splitter.PanelCollapse{Start: option.Some(true)}},
		{Content: panel("Panel 3")},
	}})
}

// Demo: group
func Group() templ.Component {
	nested := splitter.New(splitter.Props{
		Orientation: "vertical",
		Items:       []splitter.PanelProps{{Content: panel("Top")}, {Content: panel("Bottom")}},
	})
	return splitter.New(splitter.Props{
		Style: semantic.Style{"height": "300px", "box-shadow": "0 0 10px rgba(0,0,0,.1)"},
		Items: []splitter.PanelProps{{Content: panel("Left"), Collapsible: true}, {Content: content.View(nested)}},
	})
}

// Demo: lazy
func Lazy() templ.Component {
	example := func(orientation splitter.Orientation, min string) templ.Component {
		return split(splitter.Props{
			Lazy:        true,
			Orientation: orientation,
			Items:       []splitter.PanelProps{{DefaultSize: "40%", Min: min, Max: "70%", Content: panel("First")}, {Content: panel("Second")}},
		})
	}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		example("horizontal", "20%"),
		example("vertical", "30%"),
	)
}

// Demo: customize
func Customize() templ.Component {
	return config.Provider(
		config.Props{Theme: &theme.Config{Components: map[string]theme.Component{"Splitter": {Token: theme.Token{"splitBarSize": 1, "splitTriggerSize": 16}}}}},
		split(splitter.Props{
			DraggerIcon: content.View(icons.SwapOutlined()),
			Collapsible: &splitter.CollapseConfig{Icon: &splitter.CollapseIcons{Start: content.View(icons.CaretLeftOutlined()), End: content.View(icons.CaretRightOutlined())}},
			Items: []splitter.PanelProps{
				{Content: panel("Panel 1"), DefaultSize: "40%", Min: "20%", Max: "70%", Collapsible: true},
				{Content: panel("Panel 2"), Collapsible: true},
				{Content: panel("Panel 3"), Resizable: option.Some(false)},
			},
		}),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	items := []splitter.PanelProps{{Content: panel("First")}, {Content: panel("Second")}}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "large"},
		split(splitter.Props{
			Items: items,
			Styles: semantic.Styles{
				"root":            {"background-color": "#fffbe6"},
				"dragger.default": {"background-color": "rgba(194,223,252,.4)"},
			},
		}),
		split(splitter.Props{
			Items: items,
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{"root": {"background-color": "#e6f4ff"}}}
			},
		}),
	)
}

// Demo: control
func Control() templ.Component {
	enabled := state.New("splitter-enabled", true)
	reset := state.New("splitter-control-reset", false)
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		split(splitter.Props{BindReset: state.Bind(reset), Items: []splitter.PanelProps{{DefaultSize: "50%", BindResizable: state.Bind(enabled), Content: panel("First")}, {Content: panel("Second")}}}),
		flex.New(flex.Props{Justify: "space-between"},
			switcher.New(switcher.Props{Bind: state.Bind(enabled), CheckedChildren: antgo.Text("Enabled"), UncheckedChildren: antgo.Text("Disabled")}),
			button.New(button.Props{OnClick: event.Do[button.Click](state.Toggle(reset))}, antgo.Text("Reset"))))
}

// Demo: reset
func Reset() templ.Component {
	reset := state.New("splitter-reset", false)
	return split(splitter.Props{BindReset: state.Bind(reset), OnDraggerDoubleClick: event.Do[int](state.Toggle(reset)), Items: []splitter.PanelProps{
		{DefaultSize: "30%", Content: panel("Panel 1")},
		{DefaultSize: "40%", Content: panel("Panel 2")},
		{DefaultSize: "30%", Content: panel("Panel 3")},
	}})
}

// Demo: collapsible
func Collapsible() templ.Component {
	motion := state.New("splitter-motion", true)
	show := func(motion bool) templ.Component {
		p := splitter.Props{
			Collapsible: &splitter.CollapseConfig{Motion: motion},
			Items:       []splitter.PanelProps{{Content: panel("First"), Min: "20%", Collapsible: true}, {Content: panel("Second"), Collapsible: true}},
		}
		first := split(p)
		p.Orientation = "vertical"
		return flex.New(flex.Props{Gap: "middle", Orientation: flex.Vertical}, first, split(p))
	}
	return antgo.Group(
		switcher.New(switcher.Props{Bind: state.Bind(motion), CheckedChildren: antgo.Text("motion"), UncheckedChildren: antgo.Text("motion")}),
		antgo.ShowWhen(state.Truth(motion), show(true)), antgo.ShowWhen(state.Not(motion), show(false)))
}

// Demo: collapsibleIcon
func CollapsibleIcon() templ.Component {
	icons := state.New("splitter-icons", "true")
	show := func(value string) templ.Component {
		var mode any = value
		if value != "auto" {
			mode = value == "true"
		}
		collapse := splitter.PanelCollapse{Start: option.Some(true), End: option.Some(true), ShowCollapsibleIcon: mode}
		return split(splitter.Props{Items: []splitter.PanelProps{
			{Content: panel("First"), Min: "20%", Collapsible: collapse},
			{Content: panel("Second"), Collapsible: collapse},
			{Content: panel("Third"), Collapsible: collapse},
		}})
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		segmented.New(segmented.Props[string]{
			Options: segmented.Values("true", "false", "auto"),
			Bind:    state.Bind(icons),
			Style:   semantic.Style{"align-self": "flex-start"},
		}),
		antgo.ShowWhen(state.Is(icons, "true"), show("true")),
		antgo.ShowWhen(state.Is(icons, "false"), show("false")),
		antgo.ShowWhen(state.Is(icons, "auto"), show("auto")))
}
