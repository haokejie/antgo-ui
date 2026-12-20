package calendardemo

import (
	"context"
	"errors"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/calendar"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"time"
)

func custom(mux *http.ServeMux, app *antgo.App, p calendar.Props, renderer calendar.RendererConfig) (templ.Component, error) {
	renderer.Version = p.ID + "@1"
	r, err := calendar.NewRenderer("/actions/calendar/"+p.ID, p, renderer)
	if err != nil {
		return nil, err
	}
	mux.Handle(r.Path(), app.EventHandler(r))
	return r.Calendar(), nil
}

// Demo: basic
func Basic() templ.Component {
	return calendar.New(calendar.Props{RenderMode: rendering.Server})
}

// Demo: notice-calendar
func NoticeCalendar(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	render := func(_ context.Context, v date.Value, info calendar.CellInfo) (content.Node, error) {
		c, ok := v.Civil()
		if !ok {
			return content.Node{}, errors.New("calendar cell requires a date")
		}
		if info.Type == "month" {
			if c.Month == 9 {
				return content.Text("1394 Backlog number"), nil
			}
			return content.Node{}, nil
		}
		var events []templ.Component
		add := func(status badge.Status, msg string) {
			events = append(
				events,
				badge.New(badge.Props{
					Status: option.Some(status),
					Text:   content.Text(msg),
					Style: semantic.Style{
						"display":       "block",
						"white-space":   "nowrap",
						"overflow":      "hidden",
						"text-overflow": "ellipsis",
						"font-size":     "12px",
					},
				}),
			)
		}
		switch c.Day {
		case 8, 10:
			add(badge.Warning, "This is warning event.")
			add(badge.Success, "This is usual event.")
			if c.Day == 10 {
				add(badge.Error, "This is error event.")
			}
		case 15:
			add(badge.Warning, "This is warning event")
			add(badge.Success, "This is very long usual event......")
			for i := 1; i <= 4; i++ {
				add(badge.Error, fmt.Sprintf("This is error event %d.", i))
			}
		}
		return content.View(antgo.Group(events...)), nil
	}
	return custom(mux, app, calendar.Props{ID: "calendar-notices"}, calendar.RendererConfig{CellRender: render})
}

// Demo: event-range
func EventRange(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	start, err := date.Date(2026, 1, 1)
	if err != nil {
		return nil, err
	}
	p := calendar.Props{RenderMode: rendering.Server, DefaultValue: start}
	for _, event := range []struct {
		start, end   int
		title, color string
	}{
		{8, 10, "Release window", "#1677ff"},
		{14, 14, "Design review", "#52c41a"},
		{21, 24, "Maintenance", "#faad14"},
		{30, 31, "Bug fix", "#ff4d4f"},
	} {
		for day := event.start; day <= event.end; day++ {
			v, err := date.Date(2026, 1, day)
			if err != nil {
				return nil, err
			}
			label := ""
			style := semantic.Style{
				"height":               "24px",
				"line-height":          "24px",
				"background-color":     event.color,
				"color":                "#fff",
				"margin-inline":        "-8px",
				"white-space":          "nowrap",
				"text-align":           "start",
				"padding-inline-start": "8px",
			}
			if day == event.start {
				label = event.title
				style["border-start-start-radius"] = "12px"
				style["border-end-start-radius"] = "12px"
			}
			if day == event.end {
				style["border-start-end-radius"] = "12px"
				style["border-end-end-radius"] = "12px"
			}
			p.Cells = append(
				p.Cells,
				calendar.Cell{
					Value:   v,
					Mode:    calendar.Month,
					Content: content.View(element.New("div", element.Props{Style: style}, antgo.Text(label))),
				},
			)
		}
	}
	return calendar.New(p), nil
}

func mini(child templ.Component) templ.Component {
	return element.New(
		"div",
		element.Props{Style: semantic.Style{
			"width":         "300px",
			"max-width":     "100%",
			"border":        "1px solid var(--ant-color-border-secondary)",
			"border-radius": "8px",
		}},
		child,
	)
}

// Demo: card
func Card() templ.Component {
	return mini(calendar.New(calendar.Props{RenderMode: rendering.Server, Fullscreen: option.Some(false)}))
}

// Demo: select
func Select() templ.Component {
	start, err := date.Date(2017, 1, 25)
	if err != nil {
		panic(err)
	}
	label := state.New("calendar-selected-date", "2017-01-25")
	civil := expr.Get(expr.Get(expr.Values(), expr.Literal("value")), expr.Literal("civil"))
	part := func(key string, width int) expr.Expression {
		digits := expr.String(expr.Get(civil, expr.Literal(key)))
		return expr.Call("slice", expr.Call("concat", expr.Literal("000"), digits), expr.Literal(-width))
	}
	dash := expr.Literal("-")
	text := expr.Call("concat", part("year", 4), dash, part("month", 2), dash, part("day", 2))
	return antgo.Group(alert.New(alert.Props{Title: content.View(antgo.Group(antgo.Text("You selected date: "), antgo.TextBind(state.Bind(label))))}),
		calendar.New(calendar.Props{RenderMode: rendering.Server, DefaultValue: start, OnSelect: event.Do[calendar.Select](state.Update(label, text))}))
}

// Demo: lunar
func Lunar(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	render := func(_ context.Context, v date.Value, info calendar.CellInfo) (content.Node, error) {
		c, ok := v.Civil()
		if !ok {
			return content.Node{}, errors.New("lunar date requires a civil date")
		}
		if info.Type != "date" {
			return content.Node{}, nil
		}
		day := fmt.Sprintf("%04d-%02d-%02d", c.Year, c.Month, c.Day)
		return content.View(element.New(
			"time",
			element.Props{
				Class: "demo-calendar-lunar-day",
				Attrs: templ.Attributes{"datetime": day},
				Style: semantic.Style{"font-size": "12px", "color": "var(--ant-color-text-tertiary)"},
			},
		)), nil
	}
	return custom(mux, app, calendar.Props{ID: "calendar-lunar"}, calendar.RendererConfig{CellRender: render})
}

// Demo: week
func Week() templ.Component {
	return stack(
		calendar.New(calendar.Props{RenderMode: rendering.Server, ShowWeek: true}),
		calendar.New(calendar.Props{RenderMode: rendering.Server, ShowWeek: true, Fullscreen: option.Some(false)}),
	)
}

// Demo: customize-header
func CustomizeHeader(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	header := func(_ context.Context, info calendar.HeaderInfo) (templ.Component, error) {
		c, ok := info.Value.Civil()
		if !ok {
			return nil, errors.New("calendar header requires a date")
		}
		current := time.Date(c.Year, time.Month(c.Month), 1, 0, 0, 0, 0, time.UTC)
		delta := 1
		if info.Type == calendar.Year {
			delta = 12
		}
		previous, next := current.AddDate(0, -delta, 0), current.AddDate(0, delta, 0)
		prevValue, err := date.Local(date.Civil{Year: previous.Year(), Month: int(previous.Month()), Day: 1})
		if err != nil {
			return nil, err
		}
		nextValue, err := date.Local(date.Civil{Year: next.Year(), Month: int(next.Month()), Day: 1})
		if err != nil {
			return nil, err
		}
		return element.New(
			"div",
			element.Props{Style: semantic.Style{"padding": "8px"}},
			element.New("h4", element.Props{}, antgo.Text("Custom header")),
			row(
				button.New(button.Props{Icon: icons.LeftOutlined(), Attrs: templ.Attributes{"aria-label": "上个月"}, OnClick: event.Do[button.Click](info.Change(prevValue))}),
				antgo.Text(current.Format("January 2006")),
				button.New(button.Props{Icon: icons.RightOutlined(), Attrs: templ.Attributes{"aria-label": "下个月"}, OnClick: event.Do[button.Click](info.Change(nextValue))}),
			),
			row(buttonFor("Month", info.ChangeMode(calendar.Month)), buttonFor("Year", info.ChangeMode(calendar.Year))),
		), nil
	}
	node, err := custom(
		mux,
		app,
		calendar.Props{ID: "calendar-custom-header", Fullscreen: option.Some(false)},
		calendar.RendererConfig{HeaderRender: header},
	)
	if err != nil {
		return nil, err
	}
	return mini(node), nil
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(calendar.Props).Fullscreen.Or(true) {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border": "2px solid #BDE3C3", "border-radius": "10px", "background-color": "rgba(189,227,195,0.3)"}}}
		}
		return semantic.Slots{}
	}
	return stack(
		calendar.New(calendar.Props{
			RenderMode: rendering.Server,
			Fullscreen: option.Some(false),
			Styles: semantic.Styles{"root": {
				"border-radius":    "8px",
				"width":            "600px",
				"max-width":        "100%",
				"padding":          "10px",
				"background-color": "var(--ant-color-primary-bg)",
			}},
		}),
		calendar.New(calendar.Props{RenderMode: rendering.Server, ResolveSemantic: resolve}),
	)
}

func buttonFor(label string, actions ...event.Action) templ.Component {
	return button.New(button.Props{OnClick: event.Do[button.Click](actions...)}, antgo.Text(label))
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Wrap: true, Gap: 16, Align: "center"}, items...)
}
