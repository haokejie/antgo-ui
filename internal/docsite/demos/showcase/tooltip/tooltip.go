package tooltipdemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/statistic"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"net/http"
	"slices"
	"strconv"
	"time"
)

func compass(arrow string) templ.Component {
	trigger := func(side tooltip.Placement, label string) templ.Component {
		p := tooltip.Props{
			Title:         content.Text("prompt text"),
			Placement:     side,
			Arrow:         option.Some(arrow != "Hide"),
			PointAtCenter: option.Some(arrow == "Center"),
		}
		return tooltip.New(p, button.New(button.Props{Style: semantic.Style{"width": "80px"}}, antgo.Text(label)))
	}
	centered := flex.Props{Justify: "center", Gap: 8}
	vertical := flex.Props{Orientation: flex.Vertical, Gap: 8}
	return flex.New(
		flex.Props{
			Orientation: flex.Vertical,
			Gap:         8,
			Style:       semantic.Style{"width": "432px", "max-width": "100%", "margin": "0 auto"},
		},
		flex.New(centered, trigger(tooltip.TopLeft, "TL"), trigger(tooltip.Top, "Top"), trigger(tooltip.TopRight, "TR")),
		flex.New(
			flex.Props{Justify: "space-between"},
			flex.New(vertical, trigger(tooltip.LeftTop, "LT"), trigger(tooltip.Left, "Left"), trigger(tooltip.LeftBottom, "LB")),
			flex.New(vertical, trigger(tooltip.RightTop, "RT"), trigger(tooltip.Right, "Right"), trigger(tooltip.RightBottom, "RB")),
		),
		flex.New(
			centered,
			trigger(tooltip.BottomLeft, "BL"),
			trigger(tooltip.Bottom, "Bottom"),
			trigger(tooltip.BottomRight, "BR"),
		),
	)
}

// Demo: placement
func Placement() templ.Component {
	return compass("Show")
}

// Demo: arrow
func Arrow(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return selectPreview(mux, app, "tooltip-arrow", []string{"Show", "Hide", "Center"}, compass)
}

// Demo: shift
func Shift() templ.Component {
	return element.New(
		"div",
		element.Props{Style: semantic.Style{"height": "220px", "overflow": "auto"}},
		flex.New(
			flex.Props{Align: "center", Justify: "center", Style: semantic.Style{"height": "360px", "min-width": "420px"}},
			tooltip.New(
				tooltip.Props{Title: content.Text("Thanks for using antd. Have a nice day !"), Trigger: []string{"hover", "click"}},
				button.New(button.Props{Type: button.Primary}, antgo.Text("Scroll The Window")),
			),
		),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if !info.Props.(tooltip.Props).Arrow.Or(true) {
			return semantic.Slots{Styles: semantic.Styles{"container": {"background-color": "rgba(53,71,125,0.8)", "padding": "12px", "color": "#fff", "border-radius": "4px"}}}
		}
		return semantic.Slots{}
	}
	return row(
		tooltip.New(
			tooltip.Props{
				Title:  content.Text("Object text"),
				Arrow:  option.Some(false),
				Styles: semantic.Styles{"container": {"padding": "10px", "border-radius": "12px", "box-shadow": "inset 0 0 8px #ccc"}},
			},
			button.New(button.Props{}, antgo.Text("Object Style")),
		),
		tooltip.New(
			tooltip.Props{Title: content.Text("Function text"), Arrow: option.Some(false), ResolveSemantic: resolve},
			button.New(button.Props{Type: button.Primary}, antgo.Text("Function Style")),
		),
	)
}

// Demo: basic
func Basic() templ.Component {
	return tooltip.New(tooltip.Props{Title: content.Text("prompt text")}, antgo.Text("Tooltip will show on mouse enter."))
}

// Demo: smooth-transition
func SmoothTransition() templ.Component {
	pair := func(side tooltip.Placement) templ.Component {
		trigger := tooltip.New(
			tooltip.Props{Title: content.Text("Hello, Ant Design!"), Placement: side},
			button.New(button.Props{Type: button.Primary}, antgo.Text("Button")),
		)
		return flex.New(flex.Props{Gap: 8, Justify: "center"}, trigger, trigger)
	}
	return config.Provider(
		config.Props{Tooltip: &config.TooltipConfig{Unique: option.Some(true)}},
		stack(pair(tooltip.Top), pair(tooltip.Bottom)),
	)
}

// Demo: force-align
func ForceAlign(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "tooltip-async-region"
	ref := tooltip.NewRef("tooltip-async")
	load, err := event.NewEndpoint[struct{}](
		"/actions/tooltip/load",
		func(context.Context, struct{}) (event.Result, error) {
			loaded := element.New(
				"div",
				element.Props{Style: semantic.Style{"height": "80px", "margin-bottom": "16px"}},
				antgo.Text("Async content loaded."),
			)
			return event.Result{Fragments: []event.Fragment{event.Replace(id, loaded)}, Commands: []event.Command{ref.ForceAlign()}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(load.Path(), app.EventHandler(load))
	timer := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return statistic.Timer(statistic.TimerProps{
			Props:    statistic.Props{Value: time.Now().Add(2 * time.Second).UnixMilli(), Style: semantic.Style{"display": "none"}},
			Type:     statistic.CountDown,
			OnFinish: load.Binding(),
		}).Render(ctx, w)
	})
	return element.New(
		"div",
		element.Props{Style: semantic.Style{"min-height": "160px", "padding-top": "16px"}},
		antgo.Region(id, timer),
		tooltip.New(
			tooltip.Props{Ref: ref, Title: content.Text("Tooltip stays aligned"), Placement: tooltip.Top, DefaultOpen: option.Some(true)},
			button.New(button.Props{}, antgo.Text("Trigger")),
		),
	), nil
}

// Demo: colorful
func Colorful() templ.Component {
	group := func(title string, colors ...string) templ.Component {
		var tips []templ.Component
		for _, color := range colors {
			tips = append(
				tips,
				tooltip.New(
					tooltip.Props{Title: content.Text("prompt text"), Color: option.Some(color)},
					button.New(button.Props{}, antgo.Text(color)),
				),
			)
		}
		return antgo.Group(divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text(title)), row(tips...))
	}
	return antgo.Group(
		group(
			"Presets",
			"pink",
			"red",
			"yellow",
			"orange",
			"cyan",
			"green",
			"blue",
			"purple",
			"geekblue",
			"magenta",
			"volcano",
			"gold",
			"lime",
		),
		group("Custom", "#f50", "#2db7f5", "#87d068", "#108ee9"),
	)
}

// Demo: disabled
func Disabled(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "tooltip-enabled-view"
	var enable, disable event.Binding[button.Click]
	render := func(enabled bool) templ.Component {
		if enabled {
			return tooltip.New(
				tooltip.Props{Title: content.Text("prompt text")},
				button.New(button.Props{ID: "tooltip-enabled-button", OnClick: disable}, antgo.Text("Disable")),
			)
		}
		return tooltip.New(tooltip.Props{Title: content.Null()}, button.New(button.Props{ID: "tooltip-enabled-button", OnClick: enable}, antgo.Text("Enable")))
	}
	for _, enabled := range []bool{true, false} {
		ep, err := event.NewEndpoint[button.Click](
			"/actions/tooltip/"+strconv.FormatBool(enabled),
			func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(id, render(enabled))}}, nil
			},
			event.WithRegions(id),
		)
		if err != nil {
			return nil, err
		}
		mux.Handle(ep.Path(), app.EventHandler(ep))
		if enabled {
			enable = ep.Binding()
		} else {
			disable = ep.Binding()
		}
	}
	return antgo.Region(id, render(false)), nil
}

// Demo: wrap-custom-component
func WrapCustomComponent() templ.Component {
	wrapper := func(attrs templ.Attributes, child templ.Component) templ.Component {
		return element.HTML("span")(attrs, child)
	}
	return tooltip.New(
		tooltip.Props{Title: content.Text("prompt text"), RenderTrigger: wrapper},
		antgo.Text("This text is inside a component with the necessary events exposed."),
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

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Wrap: true, Gap: 16, Align: "center"}, items...)
}
