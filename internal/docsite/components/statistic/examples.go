package statisticdemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/statistic"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"time"
)

func columns(values ...templ.Component) templ.Component {
	var cols []templ.Component
	for _, v := range values {
		cols = append(cols, grid.Col(grid.ColProps{XS: 24, SM: 12}, v))
	}
	return grid.Row(grid.RowProps{Gutter: 16}, cols...)
}

// Demo: basic
func Basic() templ.Component {
	return columns(
		statistic.New(statistic.Props{Title: content.Text("Active Users"), Value: 112893}),
		antgo.Group(
			statistic.New(statistic.Props{Title: content.Text("Account Balance (CNY)"), Value: 112893, Precision: option.Some(2.0)}),
			button.New(button.Props{Type: button.Primary, Style: semantic.Style{"margin-top": "16px"}}, antgo.Text("Recharge")),
		),
		statistic.New(statistic.Props{Title: content.Text("Active Users"), Value: 112893, Loading: true}),
	)
}

// Demo: unit
func Unit() templ.Component {
	return columns(
		statistic.New(statistic.Props{Title: content.Text("Feedback"), Value: 1128, Prefix: content.View(icons.LikeOutlined())}),
		statistic.New(statistic.Props{Title: content.Text("Unmerged"), Value: 93, Suffix: content.Text("/ 100")}),
	)
}

// Demo: animated
func Animated() templ.Component {
	formatter := statistic.Formatter(func(value any) content.Node {
		return content.View(element.New(
			"span",
			element.Props{Class: "demo-statistic-countup", Attrs: templ.Attributes{"data-end": fmt.Sprint(value)}},
			antgo.Text(fmt.Sprint(value)),
		))
	})
	return columns(
		statistic.New(statistic.Props{Title: content.Text("Active Users"), Value: 112893, Formatter: formatter}),
		statistic.New(statistic.Props{Title: content.Text("Account Balance (CNY)"), Value: 112893, Precision: option.Some(2.0), Formatter: formatter}),
	)
}

// Demo: card
func Card() templ.Component {
	metric := func(title string, prefix templ.Component, color string, value float64) templ.Component {
		return card.New(
			card.Props{Variant: card.Borderless},
			statistic.New(statistic.Props{
				Title:     content.Text(title),
				Value:     value,
				Precision: option.Some(2.0),
				Styles:    semantic.Styles{"content": {"color": color}},
				Prefix:    content.View(prefix),
				Suffix:    content.Text("%"),
			}),
		)
	}
	return columns(metric("Active", icons.ArrowUpOutlined(), "#3f8600", 11.28), metric("Idle", icons.ArrowDownOutlined(), "#cf1322", 9.3))
}

// Demo: timer
func Timer() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		now := time.Now()
		timer := func(title string, kind statistic.TimerType, offset time.Duration, format string) templ.Component {
			p := statistic.TimerProps{
				Props: statistic.Props{
					Value:  now.Add(offset).UnixMilli(),
					Title:  content.Text(title),
					Styles: semantic.Styles{"content": {"font-variant-numeric": "tabular-nums"}},
				},
				Type: kind,
			}
			if format != "" {
				p.Format = option.Some(format)
			}
			return statistic.Timer(p)
		}
		before, deadline := -48*time.Hour+30*time.Second, 48*time.Hour+30*time.Second
		return stack(
			columns(
				timer("", statistic.CountDown, deadline, ""),
				timer("Milliseconds", statistic.CountDown, deadline, "HH:mm:ss:SSS"),
				timer("Countdown", statistic.CountDown, 10*time.Second, ""),
				timer("Countup", statistic.CountUp, before, ""),
			),
			timer("Day Level (Countdown)", statistic.CountDown, deadline, "D 天 H 时 m 分 s 秒"),
			timer("Day Level (Countup)", statistic.CountUp, before, "D 天 H 时 m 分 s 秒"),
		).Render(ctx, w)
	})
}

// Demo: style-class
func StyleClass() templ.Component {
	border := semantic.Style{"border": "2px dashed #ccc", "padding": "16px", "border-radius": "8px"}
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(statistic.Props).Value.(float64) < 0 {
			return semantic.Slots{Styles: semantic.Styles{
				"title":   {"color": "#ff4d4f"},
				"content": {"color": "#ff7875"},
				"value":   {"background-color": "#fff1f0", "border-radius": "4px", "padding-inline": "6px"},
			}}
		}
		return semantic.Slots{}
	}
	return stack(
		statistic.New(statistic.Props{
			Title:  content.Text("Monthly Active Users"),
			Value:  93241,
			Prefix: content.View(icons.ArrowUpOutlined()),
			Suffix: content.Text("users"),
			Style:  border,
			Styles: semantic.Styles{
				"title": {"color": "#1890ff", "font-weight": "600"},
				"value": {"background-color": "#e6f4ff", "color": "#0958d9", "padding-inline": "6px"},
			},
		}),
		statistic.New(statistic.Props{
			Title:           content.Text("Yearly Loss"),
			Value:           -18.7,
			Precision:       option.Some(1.0),
			Prefix:          content.View(icons.ArrowUpOutlined()),
			Suffix:          content.Text("%"),
			Style:           border,
			ResolveSemantic: resolve,
		}),
	)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}
