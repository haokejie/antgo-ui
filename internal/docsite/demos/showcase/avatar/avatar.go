package avatardemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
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
func Dynamic(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	names := []string{"U", "Lucy", "Tom", "Edward"}
	colors := []string{"#f56a00", "#7265e6", "#ffbf00", "#00a2ae"}
	const id = "avatar-dynamic-preview"
	var users, gaps [4][4]event.Binding[button.Click]
	render := func(i, j int) templ.Component {
		return row(
			avatar.New(avatar.Props{
				Size:  "large",
				Gap:   option.Some(float64(4 - j)),
				Body:  content.Text(names[i]),
				Style: semantic.Style{"background-color": colors[i]},
			}),
			button.New(button.Props{ID: "avatar-change-user", Size: button.Small, OnClick: users[i][j]}, antgo.Text("ChangeUser")),
			button.New(button.Props{ID: "avatar-change-gap", Size: button.Small, OnClick: gaps[i][j]}, antgo.Text("changeGap")),
		)
	}
	for i := range names {
		for j := range 4 {
			bind := func(kind string, u, g int) (event.Binding[button.Click], error) {
				path := fmt.Sprintf("/actions/avatar/%s/%d/%d", kind, i, j)
				click, err := event.NewEndpoint[button.Click](
					path,
					func(context.Context, button.Click) (event.Result, error) {
						return event.Result{Fragments: []event.Fragment{event.Replace(id, render(u, g))}}, nil
					},
					event.WithRegions(id),
				)
				if err != nil {
					return event.Binding[button.Click]{}, err
				}
				mux.Handle(path, app.EventHandler(click))
				return click.Binding(), nil
			}
			var err error
			users[i][j], err = bind("name", (i+1)%4, j)
			if err != nil {
				return nil, err
			}
			gaps[i][j], err = bind("gap", i, (j+1)%4)
			if err != nil {
				return nil, err
			}
		}
	}
	return antgo.Region(id, render(0, 0)), nil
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
func MaxCount(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type settings struct {
		Count   *float64 `json:"count"`
		Include bool     `json:"include"`
	}
	initial := settings{new(4.0), true}
	render := func(s settings) templ.Component {
		if s.Count == nil {
			return templ.NopComponent
		}
		count := 3.0
		if s.Include && *s.Count > count {
			count--
		}
		var avatars []templ.Component
		for i := range min(int(*s.Count), 10) {
			avatars = append(
				avatars,
				avatar.New(avatar.Props{Style: semantic.Style{"background-color": "#f56a00"}, Body: content.Text(string(rune('A' + i)))}),
			)
		}
		return avatar.Group(
			avatar.GroupProps{Max: &avatar.Max{Count: option.Some(count), Style: semantic.Style{"background-color": "#52c41a", "color": "#fff"}}},
			avatars...,
		)
	}
	const id = "avatar-max-preview"
	change, err := event.NewEndpoint[form.ValuesChange](
		"/actions/avatar/max-count",
		func(_ context.Context, e form.ValuesChange) (event.Result, error) {
			var s settings
			if err := e.AllValues.Decode(&s); err != nil {
				return event.Result{}, err
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(s))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return antgo.Group(
		form.New(
			form.Props[settings]{ID: "avatar-count-form", InitialValues: option.Some(initial), OnValuesChange: change.Binding()},
			form.Item(
				form.ItemProps{Name: form.Path("count"), Label: "Avatar count"},
				inputnumber.New(inputnumber.Props[*float64]{Min: 2, Max: 10, Mode: inputnumber.Spinner, Style: semantic.Style{"width": "120px"}}),
			),
			form.Item(form.ItemProps{Name: form.Path("include"), Label: "overflowInFinal"}, switcher.New(switcher.Props{})),
		),
		antgo.Region(id, render(initial)),
	), nil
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
