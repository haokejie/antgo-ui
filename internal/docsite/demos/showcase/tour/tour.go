package tourdemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/image"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/tour"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
)

func steps(id string, withCover bool) []tour.Step {
	items := []tour.Step{
		{
			Target:      tour.Target{ID: id + "-upload"},
			Title:       content.Text("Upload File"),
			Description: content.Text("Put your files here."),
		},
		{
			Target:      tour.Target{ID: id + "-save"},
			Title:       content.Text("Save"),
			Description: content.Text("Save your changes."),
		},
		{
			Target:      tour.Target{ID: id + "-more"},
			Title:       content.Text("Other Actions"),
			Description: content.Text("Click to see other actions."),
		},
	}
	if withCover {
		items[0].Cover = content.View(image.New(image.Props{Src: "/static/card-cover.svg", Width: "100%", Alt: option.Some("tour.png"), Preview: false}))
	}
	return items
}

func guide(id, label string, p tour.Props) templ.Component {
	open := state.New(id+"-open", false)
	p.BindOpen = state.Bind(open)
	p.DefaultOpen = option.Some(false)
	p.ID = id
	return antgo.Group(
		button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](state.Set(open, true))}, antgo.Text(label)),
		divider.New(divider.Props{}),
		row(
			button.New(button.Props{ID: id + "-upload"}, antgo.Text("Upload")),
			button.New(button.Props{ID: id + "-save", Type: button.Primary}, antgo.Text("Save")),
			button.New(
				button.Props{ID: id + "-more", Attrs: templ.Attributes{"aria-label": "Other Actions"}},
				antgo.Text("•••"),
			),
		),
		tour.New(p),
	)
}

// Demo: basic
func Basic() templ.Component {
	return guide("tour-basic-guide", "Begin Tour", tour.Props{Steps: steps("tour-basic-guide", true)})
}

// Demo: non-modal
func NonModal() templ.Component {
	return guide(
		"tour-non-modal-guide",
		"Begin non-modal Tour",
		tour.Props{Type: tour.Primary, Mask: false, Steps: steps("tour-non-modal-guide", true)},
	)
}

// Demo: placement
func Placement() templ.Component {
	open := state.New("tour-placement-open", false)
	target := tour.Target{ID: "tour-placement-anchor"}
	return antgo.Group(
		button.New(
			button.Props{ID: target.ID, Type: button.Primary, OnClick: event.Do[button.Click](state.Set(open, true))},
			antgo.Text("Begin Tour"),
		),
		tour.New(tour.Props{
			BindOpen:    state.Bind(open),
			DefaultOpen: option.Some(false),
			Steps: []tour.Step{
				{Title: content.Text("Center"), Description: content.Text("Displayed in the center of screen.")},
				{
					Title:       content.Text("Right"),
					Description: content.Text("On the right of target."),
					Placement:   "right",
					Target:      target,
				},
				{
					Title:       content.Text("Top"),
					Description: content.Text("On the top of target."),
					Placement:   "top",
					Target:      target,
				},
			},
		}),
	)
}

// Demo: mask
func Mask() templ.Component {
	items := steps("tour-mask-guide", true)
	items[1].Mask = tour.MaskOptions{Color: "rgba(40,0,255,.4)", Style: semantic.Style{"box-shadow": "inset 0 0 15px #fff"}}
	items[2].Mask = false
	return guide(
		"tour-mask-guide",
		"Begin Tour",
		tour.Props{
			Steps: items,
			Mask:  tour.MaskOptions{Color: "rgba(80,255,255,.4)", Style: semantic.Style{"box-shadow": "inset 0 0 15px #333"}},
		},
	)
}

// Demo: indicator
func Indicator() templ.Component {
	return guide(
		"tour-indicator-guide",
		"Begin Tour",
		tour.Props{
			Steps:            steps("tour-indicator-guide", false),
			IndicatorsRender: func(current, total int) content.Node { return content.Text(fmt.Sprintf("%d / %d", current+1, total)) },
		},
	)
}

// Demo: actions-render
func ActionsRender() templ.Component {
	const id = "tour-actions-guide"
	open := state.New(id+"-open", false)
	actions := func(origin templ.Component, info tour.ActionInfo) templ.Component {
		if info.Current == info.Total-1 {
			return origin
		}
		return antgo.Group(
			button.New(button.Props{Size: button.Small, OnClick: event.Do[button.Click](state.Set(open, false))}, antgo.Text("Skip")),
			origin,
		)
	}
	return antgo.Group(
		button.New(
			button.Props{Type: button.Primary, OnClick: event.Do[button.Click](state.Set(open, true))},
			antgo.Text("Begin Tour"),
		),
		divider.New(divider.Props{}),
		row(
			button.New(button.Props{ID: id + "-upload"}, antgo.Text("Upload")),
			button.New(button.Props{ID: id + "-save", Type: button.Primary}, antgo.Text("Save")),
			button.New(button.Props{ID: id + "-more"}, antgo.Text("•••")),
		),
		tour.New(tour.Props{
			ID:            id,
			DefaultOpen:   option.Some(false),
			BindOpen:      state.Bind(open),
			Steps:         steps(id, false),
			ActionsRender: actions,
		}),
	)
}

// Demo: gap
func Gap(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type dimensions struct {
		Radius float64 `json:"radius"`
		Offset float64 `json:"offset"`
		X      float64 `json:"x"`
		Y      float64 `json:"y"`
	}
	initial := dimensions{8, 2, 2, 2}
	ref := form.NewRef("tour-gap-fields", option.Some(initial))
	open := state.New("tour-gap-open", false)
	const id = "tour-gap-panel"
	render := func(d dimensions) templ.Component {
		return tour.New(tour.Props{
			ID:          "tour-gap-guide",
			BindOpen:    state.Bind(open),
			DefaultOpen: option.Some(false),
			Steps: []tour.Step{{
				Target:      tour.Target{ID: "tour-gap-target"},
				Title:       content.Text("Upload File"),
				Description: content.Text("Put your files here."),
			}},
			Gap: tour.GapOptions{Radius: option.Some(d.Radius), Offset: [2]float64{d.X, d.Y}},
		})
	}
	change, err := event.NewEndpoint[form.ValuesChange](
		"/actions/tour/gap",
		func(_ context.Context, e form.ValuesChange) (event.Result, error) {
			var d dimensions
			if err := e.AllValues.Decode(&d); err != nil {
				return event.Result{}, err
			}
			var commands []event.Command
			if _, changed, err := e.ChangedValues.Lookup("offset"); err != nil {
				return event.Result{}, err
			} else if changed {
				d.X, d.Y = d.Offset, d.Offset
				commands = []event.Command{
					event.Send(form.SetFieldValue(ref, form.Path("x"), d.X)),
					event.Send(form.SetFieldValue(ref, form.Path("y"), d.Y)),
				}
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(d))}, Commands: commands}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	field := func(name, label string, limit float64) templ.Component {
		return form.Item(
			form.ItemProps{Name: form.Path(name), Label: label},
			slider.New(slider.Props[float64]{Max: option.Some(limit), AriaLabelForHandle: label}),
		)
	}
	return antgo.Group(
		element.New(
			"div",
			element.Props{ID: "tour-gap-target"},
			button.New(
				button.Props{Type: button.Primary, OnClick: event.Do[button.Click](state.Set(open, true))},
				antgo.Text("Begin Tour"),
			),
			form.New(
				form.Props[dimensions]{Ref: ref, OnValuesChange: change.Binding()},
				field("radius", "Radius", 100),
				field("offset", "Offset", 50),
				field("x", "Horizontal offset", 50),
				field("y", "Vertical offset", 50),
			),
		),
		antgo.Region(id, render(initial)),
	), nil
}

// Demo: style-class
func StyleClass() templ.Component {
	style := semantic.Styles{
		"mask":    {"background-color": "rgba(0,0,0,0.3)"},
		"section": {"box-shadow": "0 4px 12px rgba(0,0,0,0.15)", "border": "2px solid #4096ff"},
		"cover":   {"border-radius": "12px 12px 0 0"},
	}
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(tour.Props).Type == tour.Primary {
			return semantic.Slots{Styles: semantic.Styles{"section": {"background-color": "rgba(205,193,255,0.8)", "box-shadow": "0 4px 12px rgba(0,0,0,0.15)"}}}
		}
		return semantic.Slots{}
	}
	return stack(
		guide("tour-styles-object", "Object Style", tour.Props{Steps: steps("tour-styles-object", true), Styles: style}),
		guide(
			"tour-styles-function",
			"Function Style",
			tour.Props{Steps: steps("tour-styles-function", true), Type: tour.Primary, ResolveSemantic: resolve},
		),
	)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Wrap: true, Gap: 16, Align: "center"}, items...)
}
