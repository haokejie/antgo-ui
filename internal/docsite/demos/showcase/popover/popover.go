package popoverdemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"slices"
)

func compass(arrow string) templ.Component {
	trigger := func(side popover.Placement, label string) templ.Component {
		p := popover.Props{
			Title:         content.Text("Title"),
			Content:       paragraphs(),
			Placement:     side,
			Arrow:         option.Some(arrow != "Hide"),
			PointAtCenter: option.Some(arrow == "Center"),
			Trigger:       []string{"click"},
		}
		return popover.New(p, button.New(button.Props{Style: semantic.Style{"width": "80px"}}, antgo.Text(label)))
	}
	centered := flex.Props{Justify: "center", Gap: 8}
	vertical := flex.Props{Orientation: flex.Vertical, Gap: 8}
	return flex.New(
		flex.Props{
			Orientation: flex.Vertical,
			Gap:         8,
			Style:       semantic.Style{"width": "432px", "max-width": "100%", "margin": "0 auto"},
		},
		flex.New(centered, trigger(popover.TopLeft, "TL"), trigger(popover.Top, "Top"), trigger(popover.TopRight, "TR")),
		flex.New(
			flex.Props{Justify: "space-between"},
			flex.New(vertical, trigger(popover.LeftTop, "LT"), trigger(popover.Left, "Left"), trigger(popover.LeftBottom, "LB")),
			flex.New(vertical, trigger(popover.RightTop, "RT"), trigger(popover.Right, "Right"), trigger(popover.RightBottom, "RB")),
		),
		flex.New(
			centered,
			trigger(popover.BottomLeft, "BL"),
			trigger(popover.Bottom, "Bottom"),
			trigger(popover.BottomRight, "BR"),
		),
	)
}

// Demo: placement
func Placement() templ.Component {
	return compass("Show")
}

// Demo: arrow
func Arrow(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return selectPreview(mux, app, "popover-arrow", []string{"Show", "Hide", "Center"}, compass)
}

// Demo: shift
func Shift() templ.Component {
	return element.New(
		"div",
		element.Props{Style: semantic.Style{"height": "220px", "overflow": "auto"}},
		flex.New(
			flex.Props{Align: "center", Justify: "center", Style: semantic.Style{"height": "360px", "min-width": "420px"}},
			popover.New(
				popover.Props{Content: content.Text("Thanks for using antd. Have a nice day !"), Trigger: []string{"hover", "click"}},
				button.New(button.Props{Type: button.Primary}, antgo.Text("Scroll The Window")),
			),
		),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if !info.Props.(popover.Props).Arrow.Or(true) {
			return semantic.Slots{Styles: semantic.Styles{"container": {"background-color": "rgba(53,71,125,0.8)", "padding": "12px", "color": "#fff", "border-radius": "4px"}}}
		}
		return semantic.Slots{}
	}
	return row(
		popover.New(
			popover.Props{
				Content: content.Text("Object text"),
				Arrow:   option.Some(false),
				Styles:  semantic.Styles{"container": {"padding": "10px", "border-radius": "12px", "box-shadow": "inset 0 0 8px #ccc"}},
			},
			button.New(button.Props{}, antgo.Text("Object Style")),
		),
		popover.New(
			popover.Props{Content: content.Text("Function text"), Arrow: option.Some(false), ResolveSemantic: resolve},
			button.New(button.Props{Type: button.Primary}, antgo.Text("Function Style")),
		),
	)
}

func paragraphs() content.Node {
	line := element.New("p", element.Props{Style: semantic.Style{"margin": "0"}}, antgo.Text("Content"))
	return content.View(antgo.Group(line, line))
}

// Demo: basic
func Basic() templ.Component {
	return popover.New(
		popover.Props{Title: content.Text("Title"), Content: paragraphs()},
		button.New(button.Props{Type: button.Primary}, antgo.Text("Hover me")),
	)
}

// Demo: triggerType
func TriggerType() templ.Component {
	trigger := func(kind, label string) templ.Component {
		return popover.New(
			popover.Props{
				Title:         content.Text("Title"),
				Content:       paragraphs(),
				Trigger:       []string{kind},
				RenderTrigger: element.HTML("button"),
				TriggerAttrs:  templ.Attributes{"type": "button"},
				TriggerStyle: semantic.Style{
					"color":         "inherit",
					"background":    "var(--ant-color-bg-container)",
					"border":        "1px solid var(--ant-color-border)",
					"padding":       "4px 15px",
					"border-radius": "6px",
					"cursor":        "pointer",
				},
			},
			antgo.Text(label),
		)
	}
	return row(trigger("hover", "Hover me"), trigger("focus", "Focus me"), trigger("click", "Click me"))
}

// Demo: control
func Control() templ.Component {
	open := state.New("popover-open", false)
	close := button.New(button.Props{Type: button.Link, OnClick: event.Do[button.Click](state.Set(open, false))}, antgo.Text("Close"))
	return popover.New(
		popover.Props{Title: content.Text("Title"), Content: content.View(close), Trigger: []string{"click"}, Bind: state.Bind(open)},
		button.New(button.Props{Type: button.Primary}, antgo.Text("Click me")),
	)
}

// Demo: hover-with-click
func HoverWithClick() templ.Component {
	clicked := state.New("popover-clicked", false)
	hovered := state.New("popover-hovered", false)
	close := button.New(
		button.Props{Type: button.Link, OnClick: event.Do[button.Click](state.Set(clicked, false), state.Set(hovered, false))},
		antgo.Text("Close"),
	)
	return popover.New(
		popover.Props{
			Title:        content.Text("Hover title"),
			Content:      content.Text("This is hover content."),
			Bind:         state.Bind(hovered),
			Trigger:      []string{"hover"},
			OnOpenChange: event.Do[bool](state.Set(clicked, false)),
		},
		popover.New(
			popover.Props{
				Title:        content.Text("Click title"),
				Content:      content.View(antgo.Group(antgo.Text("This is click content."), close)),
				Trigger:      []string{"click"},
				Bind:         state.Bind(clicked),
				OnOpenChange: event.Do[bool](state.Set(hovered, false)),
			},
			button.New(button.Props{}, antgo.Text("Hover and click")),
		),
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
