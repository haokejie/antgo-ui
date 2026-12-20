package floatbuttondemo

import (
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/floatbutton"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

func stage(items ...templ.Component) templ.Component {
	return element.New(
		"div",
		element.Props{Style: semantic.Style{"height": "320px", "position": "relative", "width": "100%"}},
		items...,
	)
}

func at(right int) semantic.Style {
	return semantic.Style{"position": "absolute", "inset-inline-end": fmt.Sprintf("%dpx", right), "bottom": "24px"}
}

// Demo: basic
func Basic() templ.Component {
	return stage(floatbutton.New(floatbutton.Props{Style: at(24), OnClick: event.Do[floatbutton.Click](message.Info("onClick"))}))
}

// Demo: type
func Type() templ.Component {
	return stage(
		floatbutton.New(floatbutton.Props{Style: at(24), Icon: content.View(icons.QuestionCircleOutlined()), Type: "primary"}),
		floatbutton.New(floatbutton.Props{Style: at(94), Icon: content.View(icons.QuestionCircleOutlined())}),
	)
}

// Demo: shape
func Shape() templ.Component {
	return stage(
		floatbutton.New(floatbutton.Props{Style: at(94), Icon: content.View(icons.CustomerServiceOutlined()), Type: "primary", Shape: "circle"}),
		floatbutton.New(floatbutton.Props{Style: at(24), Icon: content.View(icons.CustomerServiceOutlined()), Type: "primary", Shape: "square"}),
	)
}

// Demo: content
func Content() templ.Component {
	return stage(
		floatbutton.New(floatbutton.Props{Style: at(24), Shape: "square", Icon: content.View(icons.FileTextOutlined()), Content: content.Text("HELP INFO")}),
		floatbutton.New(floatbutton.Props{Style: at(94), Shape: "square", Content: content.Text("HELP INFO")}),
		floatbutton.New(floatbutton.Props{Style: at(164), Shape: "square", Icon: content.View(icons.FileTextOutlined()), Content: content.Text("HELP")}),
	)
}

// Demo: tooltip
func Tooltip() templ.Component {
	upper := at(24)
	upper["bottom"] = "108px"
	return stage(
		floatbutton.New(floatbutton.Props{
			Style:   upper,
			Tooltip: tooltip.Props{Title: content.Text("Since 5.25.0+"), Color: option.Some("blue"), Placement: "top"},
		}),
		floatbutton.New(floatbutton.Props{Style: at(24), Tooltip: "Documents"}),
	)
}

// Demo: group
func Group() templ.Component {
	pair := func(shape floatbutton.Shape, right int) templ.Component {
		items := []templ.Component{floatbutton.New(floatbutton.Props{Icon: content.View(icons.QuestionCircleOutlined())}), floatbutton.New(floatbutton.Props{})}
		if shape == "square" {
			items = append(items, floatbutton.New(floatbutton.Props{Icon: content.View(icons.SyncOutlined())}))
		}
		items = append(items, floatbutton.BackTop(floatbutton.BackTopProps{VisibilityHeight: option.Some(0.0)}))
		return floatbutton.Group(floatbutton.GroupProps{Props: floatbutton.Props{Shape: shape, Style: at(right)}}, items...)
	}
	return stage(pair("circle", 24), pair("square", 94))
}

func actions(p floatbutton.GroupProps) templ.Component {
	return floatbutton.Group(p, floatbutton.New(floatbutton.Props{}), floatbutton.New(floatbutton.Props{Icon: content.View(icons.CommentOutlined())}))
}

// Demo: group-menu
func GroupMenu() templ.Component {
	return stage(
		actions(floatbutton.GroupProps{Props: floatbutton.Props{Style: at(24), Icon: content.View(icons.CustomerServiceOutlined()), Type: "primary"}, Trigger: "click"}),
		actions(floatbutton.GroupProps{Props: floatbutton.Props{Style: at(94), Icon: content.View(icons.CustomerServiceOutlined()), Type: "primary"}, Trigger: "hover"}),
	)
}

// Demo: controlled
func Controlled() templ.Component {
	open := state.New("float-button-open", true)
	group := func(right string, shape floatbutton.Shape) templ.Component {
		style := semantic.Style{"position": "absolute", "inset-inline-end": right}
		return floatbutton.Group(
			floatbutton.GroupProps{
				Props:    floatbutton.Props{Style: style, Shape: shape, Icon: content.View(icons.CustomerServiceOutlined())},
				Trigger:  "click",
				OpenWhen: state.Truth(open),
			},
			floatbutton.New(floatbutton.Props{}),
			floatbutton.New(floatbutton.Props{}),
			floatbutton.New(floatbutton.Props{Icon: content.View(icons.CommentOutlined())}),
		)
	}
	return stage(
		switcher.New(switcher.Props{Bind: state.Bind(open), Style: semantic.Style{"margin": "16px"}}),
		group("24px", "circle"),
		group("88px", "square"),
	)
}

// Demo: placement
func Placement() templ.Component {
	var groups []templ.Component
	for i, direction := range []floatbutton.Placement{"top", "right", "bottom", "left"} {
		style := at([]int{30, -20, 30, 80}[i])
		style["bottom"] = []string{"80px", "30px", "-20px", "30px"}[i]
		icon := []icons.Component{icons.UpOutlined, icons.RightOutlined, icons.DownOutlined, icons.LeftOutlined}[i]
		groups = append(groups, actions(floatbutton.GroupProps{
			Props:     floatbutton.Props{Style: style, Icon: content.View(icon())},
			Trigger:   "click",
			Placement: direction,
		}))
	}
	return flex.New(
		flex.Props{Align: "center", Justify: "center", Style: semantic.Style{"height": "380px"}},
		element.New(
			"div",
			element.Props{Style: semantic.Style{"width": "100px", "height": "100px", "position": "relative"}},
			groups...,
		),
	)
}

// Demo: draggable
func Draggable() templ.Component {
	style := at(24)
	style["touch-action"] = "none"
	style["cursor"] = "grab"
	return stage(floatbutton.New(floatbutton.Props{Class: "demo-float-button-draggable", Style: style}))
}

func scroll(id string, progress bool) templ.Component {
	var lines []templ.Component
	for range 7 {
		lines = append(lines, element.New("div", element.Props{}, antgo.Text("Scroll to bottom")))
	}
	top := func(right int, shape floatbutton.Shape) templ.Component {
		p := floatbutton.BackTopProps{
			Props:        floatbutton.Props{Style: at(right), Shape: shape},
			ShowProgress: progress,
			Target:       container.Element(id),
		}
		if progress {
			p.VisibilityHeight = option.Some(0.0)
		}
		return floatbutton.BackTop(p)
	}
	return stage(
		element.New(
			"div",
			element.Props{ID: id, Style: semantic.Style{"height": "100%", "overflow": "auto"}},
			element.New(
				"div",
				element.Props{Style: semantic.Style{"height": "960px", "padding": "10px", "background": "linear-gradient(transparent,#1677ff25)"}},
				lines...,
			),
		),
		top(24, "circle"),
		top(88, "square"),
	)
}

// Demo: back-top
func BackTop() templ.Component {
	return scroll("float-scroll", false)
}

// Demo: progress-ring
func ProgressRing() templ.Component {
	return scroll("float-progress", true)
}

// Demo: badge
func Badge() templ.Component {
	return stage(
		floatbutton.New(floatbutton.Props{Style: at(164), Badge: &badge.Props{Dot: option.Some(true)}}),
		floatbutton.Group(
			floatbutton.GroupProps{Props: floatbutton.Props{Style: at(94)}},
			floatbutton.New(floatbutton.Props{
				Tooltip: "custom badge color",
				Badge:   &badge.Props{Count: content.Number(5), Color: option.Some("blue")},
			}),
			floatbutton.New(floatbutton.Props{Badge: &badge.Props{Count: content.Number(5)}}),
		),
		floatbutton.Group(
			floatbutton.GroupProps{Props: floatbutton.Props{Style: at(24)}},
			floatbutton.New(floatbutton.Props{Icon: content.View(icons.QuestionCircleOutlined()), Badge: &badge.Props{Count: content.Number(12)}}),
			floatbutton.New(floatbutton.Props{Badge: &badge.Props{Count: content.Number(123), OverflowCount: option.Some(999.0)}}),
			floatbutton.BackTop(floatbutton.BackTopProps{VisibilityHeight: option.Some(0.0)}),
		),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	return stage(floatbutton.Group(
		floatbutton.GroupProps{Props: floatbutton.Props{Style: at(94)}},
		floatbutton.New(floatbutton.Props{
			Type:    "primary",
			Tooltip: "custom style class",
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{"root": {"background-color": "#171717"}, "content": {"color": "#fff"}}}
			},
		}),
		floatbutton.New(floatbutton.Props{Icon: content.View(icons.QuestionCircleOutlined()), Styles: semantic.Styles{"root": {"box-shadow": "0 1px 2px 0 rgba(0,0,0,.05)"}}}),
	))
}
