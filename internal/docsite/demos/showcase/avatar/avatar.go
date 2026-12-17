package avatardemo

import (
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

func userIcon() content.Node {
	return content.View(templ.Raw(`<svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="7" r="5"/><path d="M3 22a9 9 0 0118 0"/></svg>`))
}

func logo() content.Node {
	return content.View(templ.Raw(`<svg width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 0 8 8-2 2-6-6-8 8 8 8 8-8 2-2 2 2-12 12L0 12z"/><circle cx="12" cy="12" r="3"/></svg>`))
}

// Demo: basic
func Basic() templ.Component {
	shapes := func(shape avatar.Shape) templ.Component {
		var items []templ.Component
		for _, size := range []any{64, "large", nil, "small", 14} {
			items = append(items, avatar.New(avatar.Props{Shape: shape, Size: size, Icon: userIcon()}))
		}
		return row(items...)
	}
	return stack(shapes(avatar.Circle), shapes(avatar.Square))
}

const picture = "/static/docs/samples/avatar.svg"

// Demo: type
func Type() templ.Component {
	return row(
		avatar.New(avatar.Props{Icon: userIcon()}),
		avatar.New(avatar.Props{Body: content.Text("U")}),
		avatar.New(avatar.Props{Size: 40, Body: content.Text("USER")}),
		avatar.New(avatar.Props{Src: content.Text(picture)}),
		avatar.New(avatar.Props{Src: content.Text(picture), Draggable: option.Some(false), Alt: option.Some("avatar")}),
		avatar.New(avatar.Props{Style: semantic.Style{"background-color": "#fde3cf", "color": "#f56a00"}, Body: content.Text("U")}),
		avatar.New(avatar.Props{Style: semantic.Style{"background-color": "#87d068"}, Icon: userIcon()}),
	)
}

// Demo: dynamic
func Dynamic() templ.Component {
	names := []string{"U", "Lucy", "Tom", "Edward"}
	colors := []string{"#f56a00", "#7265e6", "#ffbf00", "#00a2ae"}
	index := state.New("avatar-user", 0)
	gap := state.New("avatar-gap", 4.0)
	var users []templ.Component
	for i, name := range names {
		users = append(users, antgo.ShowWhen(state.Is(index, i), avatar.New(avatar.Props{
			Size: "large", BindGap: state.Bind(gap), Body: content.Text(name), Style: semantic.Style{"background-color": colors[i]},
		})))
	}
	next := expr.Call("remainder", expr.Call("add", expr.Value(), expr.Literal(1)), expr.Literal(len(names)))
	shrink := expr.If(expr.Call("equal", expr.Value(), expr.Literal(1)), expr.Literal(4), expr.Call("subtract", expr.Value(), expr.Literal(1)))
	return row(antgo.Group(users...),
		button.New(button.Props{ID: "avatar-change-user", Size: button.Small, OnClick: event.Do[button.Click](state.Update(index, next))}, antgo.Text("ChangeUser")),
		button.New(button.Props{ID: "avatar-change-gap", Size: button.Small, OnClick: event.Do[button.Click](state.Update(gap, shrink))}, antgo.Text("changeGap")))
}

// Demo: badge
func Badge() templ.Component {
	square := avatar.New(avatar.Props{Shape: avatar.Square, Icon: userIcon()})
	return flex.New(
		flex.Props{Gap: 24},
		badge.New(badge.Props{Count: content.Number(1)}, square),
		badge.New(badge.Props{Dot: option.Some(true)}, square),
	)
}

// Demo: group
func Group() templ.Component {
	members := func(props avatar.GroupProps) templ.Component {
		first := avatar.New(avatar.Props{Src: content.Text(picture)})
		if props.Shape == avatar.Square {
			first = avatar.New(avatar.Props{Body: content.Text("A"), Style: semantic.Style{"background-color": "#fde3cf"}})
		}
		return avatar.Group(
			props,
			first,
			avatar.New(avatar.Props{Body: content.Text("K"), Style: semantic.Style{"background-color": "#f56a00"}}),
			tooltip.New(
				tooltip.Props{Title: content.Text("Ant User")},
				avatar.New(avatar.Props{Icon: userIcon(), Style: semantic.Style{"background-color": "#87d068"}}),
			),
			avatar.New(avatar.Props{Icon: logo(), Style: semantic.Style{"background-color": "#1677ff"}}),
		)
	}
	limit := avatar.Max{Count: option.Some(2.0), Style: semantic.Style{"color": "#f56a00", "background-color": "#fde3cf"}}
	click := limit
	click.Popover = &popover.Props{Trigger: []string{"click"}}
	line := divider.New(divider.Props{})
	return antgo.Group(
		members(avatar.GroupProps{}),
		line,
		members(avatar.GroupProps{Max: &limit}),
		line,
		members(avatar.GroupProps{Size: "large", Max: &limit}),
		line,
		members(avatar.GroupProps{Size: "large", Max: &click}),
		line,
		members(avatar.GroupProps{Shape: avatar.Square}),
	)
}

// Demo: max-count
func MaxCount() templ.Component {
	count := state.New("avatar-count", new(4.0))
	include := state.New("avatar-overflow", true)
	// 仅准备两种溢出布局，避免为每个数量重建整组头像。
	member := func(i int) templ.Component {
		return avatar.New(avatar.Props{Style: semantic.Style{"background-color": "#f56a00"}, Body: content.Text(string(rune('A' + i)))})
	}
	atLeast := func(n int) state.Condition {
		var tests []state.Condition
		for i := n; i <= 10; i++ {
			tests = append(tests, state.Is(count, new(float64(i))))
		}
		return state.Any(tests...)
	}
	var actions []event.Action
	overflow := func(visible int) templ.Component {
		label := state.New(fmt.Sprintf("avatar-overflow-%d", visible), fmt.Sprintf("+%d", 4-visible))
		n := expr.Call("coalesce", expr.Get(expr.Values(), expr.Literal("value")), expr.Literal(0))
		actions = append(actions, state.Update(label, expr.Call("concat", expr.Literal("+"), expr.String(expr.Call("subtract", n, expr.Literal(visible))))))
		var hidden []templ.Component
		for i := visible; i < 10; i++ {
			hidden = append(hidden, antgo.ShowWhen(atLeast(i+1), member(i)))
		}
		return popover.New(popover.Props{Content: content.View(row(hidden...)), DestroyOnHidden: option.Some(true)},
			avatar.New(avatar.Props{BindText: state.Bind(label), Style: semantic.Style{"background-color": "#52c41a", "color": "#fff"}}))
	}
	preview := avatar.Group(avatar.GroupProps{},
		member(0), member(1),
		antgo.ShowWhen(state.Any(state.Is(count, new(3.0)), state.All(state.Not(include), atLeast(4))), member(2)),
		antgo.ShowWhen(state.All(atLeast(4), state.Truth(include)), overflow(2)),
		antgo.ShowWhen(state.All(atLeast(4), state.Not(include)), overflow(3)))
	return stack(row(antgo.Text("Avatar count"),
		inputnumber.New(inputnumber.Props[*float64]{Bind: state.Bind(count), OnChange: event.Do[inputnumber.Change[*float64]](actions...), Min: 2, Max: 10, Precision: option.Some(0.0), Mode: inputnumber.Spinner, Style: semantic.Style{"width": "120px"}, Attrs: templ.Attributes{"aria-label": "Avatar count"}})),
		row(antgo.Text("overflowInFinal"), switcher.New(switcher.Props{Bind: state.Bind(include)})),
		antgo.ShowWhen(atLeast(2), preview))
}

// Demo: responsive
func Responsive() templ.Component {
	return avatar.New(avatar.Props{Size: avatar.Responsive{"xs": 24, "sm": 32, "md": 40, "lg": 64, "xl": 80, "xxl": 100}, Icon: logo()})
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Wrap: true, Gap: 16, Align: "center"}, items...)
}
