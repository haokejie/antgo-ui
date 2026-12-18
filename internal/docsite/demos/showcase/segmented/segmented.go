package segmenteddemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"strconv"
	"strings"
)

func periods() []segmented.Option[string] {
	return segmented.Values("Daily", "Weekly", "Monthly", "Quarterly", "Yearly")
}

func views() []segmented.Option[string] {
	return []segmented.Option[string]{{Value: "List", Icon: content.View(icons.BarsOutlined())}, {Value: "Kanban", Icon: content.View(icons.AppstoreOutlined())}}
}

// Demo: basic
func Basic() templ.Component {
	return segmented.New(segmented.Props[string]{Options: periods()})
}

// Demo: vertical
func Vertical() templ.Component {
	return segmented.New(segmented.Props[string]{Orientation: segmented.Vertical, Options: views()})
}

// Demo: block
func Block() templ.Component {
	return segmented.New(segmented.Props[string]{Block: true, Options: segmented.Values("123", "456", "longtext-longtext-longtext-longtext")})
}

// Demo: shape
func Shape() templ.Component {
	const id = "segmented-round"
	selected := state.New("segmented-theme", "light")
	render := func(size string) templ.Component {
		return segmented.New(segmented.Props[string]{
			Size:    config.Size(size),
			Shape:   segmented.Round,
			Bind:    state.Bind(selected),
			Options: []segmented.Option[string]{{Value: "light", Icon: content.View(icons.SunOutlined())}, {Value: "dark", Icon: content.View(icons.MoonOutlined())}},
		})
	}
	size := state.New(id, "medium")
	return stack(segmented.New(segmented.Props[string]{Options: segmented.Values("small", "medium", "large"), Bind: state.Bind(size)}),
		antgo.ShowWhen(state.Is(size, "small"), render("small")), antgo.ShowWhen(state.Is(size, "medium"), render("medium")), antgo.ShowWhen(state.Is(size, "large"), render("large")))
}

// Demo: disabled
func Disabled() templ.Component {
	options := periods()
	options[1].Disabled = true
	options[3].Disabled = true
	return stack(
		segmented.New(segmented.Props[string]{Disabled: option.Some(true), Options: segmented.Values("Map", "Transit", "Satellite")}),
		segmented.New(segmented.Props[string]{Options: options}),
	)
}

// Demo: controlled
func Controlled() templ.Component {
	view := state.New("segmented-map", "Map")
	return segmented.New(segmented.Props[string]{Options: segmented.Values("Map", "Transit", "Satellite"), Bind: state.Bind(view)})
}

// Demo: custom
func Custom() templ.Component {
	label := func(top templ.Component, bottom string) content.Node {
		return content.View(element.New(
			"div",
			element.Props{Style: semantic.Style{"padding": "4px"}},
			top,
			element.New("div", element.Props{}, antgo.Text(bottom)),
		))
	}
	var users, seasons []segmented.Option[string]
	for i, p := range []avatar.Props{
		{Src: content.Text("/static/docs/samples/avatar.svg")},
		{Style: semantic.Style{"background-color": "#f56a00"}, Body: content.Text("K")},
		{Style: semantic.Style{"background-color": "#87d068"}, Icon: content.View(icons.UserOutlined())},
	} {
		id := strconv.Itoa(i + 1)
		users = append(
			users,
			segmented.Option[string]{Value: "user" + id, Label: label(avatar.New(p), "User "+id), Tooltip: "hello user" + id},
		)
	}
	for i, s := range []string{"Spring", "Summer", "Autumn", "Winter"} {
		months := []string{"Jan-Mar", "Apr-Jun", "Jul-Sept", "Oct-Dec"}
		seasons = append(seasons, segmented.Option[string]{Value: strings.ToLower(s), Label: label(antgo.Text(s), months[i])})
	}
	return stack(
		segmented.New(segmented.Props[string]{Options: users}),
		segmented.New(segmented.Props[string]{Options: seasons}),
	)
}

// Demo: dynamic
func Dynamic() templ.Component {
	loaded := state.New("segmented-more", false)
	current := state.New("segmented-more-current", "Daily")
	options := periods()
	return stack(
		antgo.ShowWhen(state.Not(loaded), segmented.New(segmented.Props[string]{Bind: state.Bind(current), Options: options[:3]})),
		antgo.ShowWhen(state.Truth(loaded), segmented.New(segmented.Props[string]{Bind: state.Bind(current), Options: options})),
		button.New(button.Props{Type: button.Primary, DisabledWhen: state.Truth(loaded), OnClick: event.Do[button.Click](state.Set(loaded, true))}, antgo.Text("Load more options")))
}

// Demo: size
func Size() templ.Component {
	var controls []templ.Component
	for _, size := range []config.Size{config.Large, config.Medium, config.Small} {
		controls = append(controls, segmented.New(segmented.Props[string]{Size: size, Options: periods()}))
	}
	return stack(controls...)
}

// Demo: with-icon
func WithIcon() templ.Component {
	options := views()
	for i := range options {
		options[i].Label = content.Text(options[i].Value)
	}
	calendar := templ.Raw(`<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>`)
	options = append(
		options,
		segmented.Option[string]{Value: "Calendar", Label: content.Text("Calendar"), Icon: content.View(calendar)},
	)
	return segmented.New(segmented.Props[string]{Options: options})
}

// Demo: icon-only
func IconOnly() templ.Component {
	return segmented.New(segmented.Props[string]{Options: views()})
}

// Demo: with-name
func WithName() templ.Component {
	return segmented.New(segmented.Props[string]{Name: option.Some("group"), Options: periods()})
}

// Demo: style-class
func StyleClass() templ.Component {
	options := []segmented.Option[string]{
		{Value: "boost", Label: content.Text("Boost"), Icon: content.View(icons.RocketOutlined())},
		{Value: "stream", Label: content.Text("Stream"), Icon: content.View(icons.ThunderboltOutlined())},
		{Value: "cloud", Label: content.Text("Cloud"), Icon: content.View(icons.CloudOutlined())},
	}
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(segmented.Props[string]).Orientation == segmented.Vertical {
			return semantic.Slots{Styles: semantic.Styles{
				"root": {"border": "1px solid #77BEF0", "padding": "4px", "width": "100px"},
				"icon": {"color": "#77BEF0"},
				"item": {"text-align": "start"},
			}}
		}
		return semantic.Slots{}
	}
	return stack(
		segmented.New(segmented.Props[string]{Options: options, Styles: semantic.Styles{"root": {"padding": "4px", "width": "260px"}}}),
		segmented.New(segmented.Props[string]{Options: options, Orientation: segmented.Vertical, ResolveSemantic: resolve}),
	)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Align: "flex-start", Gap: 8}, items...)
}
