package popconfirmdemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/popconfirm"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"time"
)

func prompt() popconfirm.Props {
	return popconfirm.Props{
		Title:       content.Text("Delete the task"),
		Description: content.Text("Are you sure to delete this task?"),
		OkText:      content.Text("Yes"),
		CancelText:  content.Text("No"),
	}
}

// Demo: basic
func Basic() templ.Component {
	p := prompt()
	p.OnConfirm = event.Do[popconfirm.Confirm](message.Success("Click on Yes"))
	p.OnCancel = event.Do[popconfirm.Cancel](message.Error("Click on No"))
	return popconfirm.New(p, button.New(button.Props{Danger: true}, antgo.Text("Delete")))
}

// Demo: locale
func Locale() templ.Component {
	return popconfirm.New(prompt(), button.New(button.Props{Danger: true}, antgo.Text("Delete")))
}

// Demo: icon
func Icon() templ.Component {
	p := prompt()
	p.Icon = content.View(element.New("span", element.Props{Style: semantic.Style{"color": "red"}}, antgo.Text("?")))
	return popconfirm.New(p, button.New(button.Props{Danger: true}, antgo.Text("Delete")))
}

// Demo: placement
func Placement() templ.Component {
	positions := [][]string{
		{"topLeft", "top", "topRight"},
		{"leftTop", "rightTop"},
		{"left", "right"},
		{"leftBottom", "rightBottom"},
		{"bottomLeft", "bottom", "bottomRight"},
	}
	labels := map[string]string{
		"topLeft":     "TL",
		"top":         "Top",
		"topRight":    "TR",
		"leftTop":     "LT",
		"left":        "Left",
		"leftBottom":  "LB",
		"rightTop":    "RT",
		"right":       "Right",
		"rightBottom": "RB",
		"bottomLeft":  "BL",
		"bottom":      "Bottom",
		"bottomRight": "BR",
	}
	var rows []templ.Component
	for _, row := range positions {
		var buttons []templ.Component
		for _, position := range row {
			p := prompt()
			p.Placement = popconfirm.Placement(position)
			buttons = append(
				buttons,
				popconfirm.New(p, button.New(button.Props{Style: semantic.Style{"width": "80px"}}, antgo.Text(labels[position]))),
			)
		}
		justify := "center"
		if len(row) == 2 {
			justify = "space-between"
		}
		rows = append(rows, flex.New(flex.Props{Justify: justify, Gap: 8}, buttons...))
	}
	return flex.New(flex.Props{
		Orientation: flex.Vertical,
		Gap:         "small",
		Style:       semantic.Style{"max-width": "540px", "overflow-x": "auto"},
	}, rows...)
}

// Demo: shift
func Shift() templ.Component {
	const id = "popconfirm-scroll"
	return element.New(
		"div",
		element.Props{ID: id, Style: semantic.Style{
			"position": "relative", "height": "300px", "overflow": "auto",
		}},
		flex.New(
			flex.Props{Style: semantic.Style{"width": "180%", "height": "600px", "padding": "120px 24px"}},
			popconfirm.New(
				popconfirm.Props{
					Title:          content.Text("Thanks for using antd. Have a nice day !"),
					PopupContainer: id,
					Open:           option.Some(true),
				},
				button.New(button.Props{Type: button.Primary}, antgo.Text("Scroll The Window")),
			),
		),
	)
}

// Demo: dynamic-trigger
func DynamicTrigger(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "popconfirm-condition"
	show := func(direct bool) templ.Component {
		action := message.Success("Next step.")
		if direct {
			return button.New(button.Props{Danger: true, OnClick: event.Do[button.Click](action)}, antgo.Text("Delete a task"))
		}
		p := prompt()
		p.OnConfirm = event.Do[popconfirm.Confirm](action)
		p.OnCancel = event.Do[popconfirm.Cancel](message.Info("Click on cancel."))
		return popconfirm.New(p, button.New(button.Props{Danger: true}, antgo.Text("Delete a task")))
	}
	toggle, err := update(mux, app, id, id, func(e switcher.Change) templ.Component { return show(e.Checked) })
	if err != nil {
		return nil, err
	}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "start"},
		antgo.Region(id, show(true)),
		flex.New(
			flex.Props{Gap: "small"},
			antgo.Text("Whether directly execute"),
			switcher.New(switcher.Props{DefaultChecked: option.Some(true), OnChange: toggle}),
		),
	), nil
}

func confirmAfter(mux *http.ServeMux, app *antgo.App, id, label string, delay time.Duration) (templ.Component, error) {
	endpoint, err := event.NewEndpoint[popconfirm.Confirm](
		"/actions/showcase/"+id,
		func(ctx context.Context, _ popconfirm.Confirm) (event.Result, error) {
			select {
			case <-ctx.Done():
				return event.Result{}, ctx.Err()
			case <-time.After(delay):
				return event.Result{}, nil
			}
		},
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return popconfirm.New(
		popconfirm.Props{Title: content.Text("Title"), Description: content.Text(label), OnConfirm: endpoint.Binding()},
		button.New(button.Props{Type: button.Primary}, antgo.Text(label)),
	), nil
}

// Demo: async
func Async(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return confirmAfter(mux, app, "popconfirm-async", "Open Popconfirm with async logic", 2*time.Second)
}

// Demo: promise
func Promise(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return confirmAfter(mux, app, "popconfirm-promise", "Open Popconfirm with Promise", 3*time.Second)
}

// Demo: style-class
func StyleClass() templ.Component {
	p := prompt()
	p.Styles = semantic.Styles{
		"container": {
			"padding":          "10px",
			"background-color": "#eee",
			"box-shadow":       "inset 5px 5px 3px #fff,inset -5px -5px 3px #ddd,0 0 3px rgba(0,0,0,.2)",
		},
		"title": {"color": "#262626"},
	}
	first := popconfirm.New(p, button.New(button.Props{}, antgo.Text("Object Style")))
	p.Styles = nil
	p.ResolveSemantic = func(info semantic.Info) semantic.Slots {
		return semantic.Slots{Styles: semantic.Styles{"container": {"padding": "12px", "border": "1px solid #1677ff", "border-radius": "12px"}}}
	}
	return flex.New(
		flex.Props{Gap: "small", Wrap: true},
		first,
		popconfirm.New(p, button.New(button.Props{Type: button.Primary}, antgo.Text("Function Style"))),
	)
}

func update[E any](mux *http.ServeMux, app *antgo.App, path, id string, render func(E) templ.Component) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E](
		"/actions/showcase/"+path,
		func(_ context.Context, e E) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(e))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
