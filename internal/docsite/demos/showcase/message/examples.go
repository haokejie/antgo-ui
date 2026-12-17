package messagedemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/statistic"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"time"
)

func trigger(text string, action event.Action) templ.Component {
	return button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](action)}, antgo.Text(text))
}

// Demo: hooks
func Hooks() templ.Component {
	ref := message.NewRef("message-hooks-example")
	return antgo.Group(
		message.NewHolder(message.HolderProps{Ref: ref}),
		trigger("Display normal message", ref.Info("Hello, Ant Design!")),
	)
}

// Demo: other
func Other() templ.Component {
	ref := message.NewRef("message-types")
	var buttons []templ.Component
	for _, item := range []struct {
		label  string
		action event.Action
	}{
		{"Success", ref.Success("This is a success message")},
		{"Error", ref.Error("This is an error message")},
		{"Warning", ref.Warning("This is a warning message")},
	} {
		buttons = append(buttons, button.New(button.Props{OnClick: event.Do[button.Click](item.action)}, antgo.Text(item.label)))
	}
	return antgo.Group(message.NewHolder(message.HolderProps{Ref: ref}), flex.New(flex.Props{Gap: "small", Wrap: true}, buttons...))
}

// Demo: duration
func Duration() templ.Component {
	return button.New(
		button.Props{OnClick: event.Do[button.Click](message.Success(message.Args{
			Content:  content.Text("This is a prompt message for success, and it will disappear in 10 seconds"),
			Duration: option.Some[any](10),
		}))},
		antgo.Text("Customized display duration"),
	)
}

// Demo: loading
func Loading() templ.Component {
	return button.New(
		button.Props{OnClick: event.Do[button.Click](message.Loading(message.Args{Content: content.Text("Action in progress.."), Duration: option.Some[any](2.5)}))},
		antgo.Text("Display a loading indicator"),
	)
}

// Demo: thenable
func Thenable() templ.Component {
	last := message.Info(message.Args{Content: content.Text("Loading finished"), Duration: option.Some[any](2.5)})
	success := message.Success(message.Args{
		Content:  content.Text("Loading finished"),
		Duration: option.Some[any](2.5),
		OnClose:  event.Do[message.Close](last),
	})
	start := message.Loading(message.Args{
		Content:  content.Text("Action in progress.."),
		Duration: option.Some[any](2.5),
		OnClose:  event.Do[message.Close](success),
	})
	return button.New(button.Props{OnClick: event.Do[button.Click](start)}, antgo.Text("Display sequential messages"))
}

// Demo: update
func Update(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	k := key.String("message-updatable")
	return sequence(
		mux,
		app,
		"message-update-example",
		"Open the message box",
		time.Second,
		message.Loading(message.Args{Key: k, Content: content.Text("Loading...")}),
		message.Success(message.Args{Key: k, Content: content.Text("Loaded!"), Duration: option.Some[any](2)}),
	)
}

// Demo: info
func Info() templ.Component {
	return trigger("Static Method", message.Info("This is a normal message"))
}

// Demo: style-class
func StyleClass() templ.Component {
	ref := message.NewRef("message-style-example")
	success := message.Args{
		Type:    message.SuccessType,
		Content: content.Text("This is a message with object styles"),
		Styles: semantic.Styles{
			"root": {
				"background-color": "#f6ffed",
				"border":           "2px solid #95de64",
				"border-radius":    "16px",
				"box-shadow":       "4px 4px 0 #d9f7be",
			},
			"icon":  {"color": "#237804"},
			"title": {"color": "#237804", "font-weight": "600"},
		},
	}
	failure := message.Args{
		Type:    message.ErrorType,
		Content: content.Text("This is a message with function styles"),
		ResolveSemantic: func(info semantic.Info) semantic.Slots {
			return semantic.Slots{Styles: semantic.Styles{
				"root":  {"background-color": "#fff2f0", "border": "2px solid #ff7875", "border-radius": "16px"},
				"title": {"color": "#a8071a"},
			}}
		},
	}
	return antgo.Group(
		message.NewHolder(message.HolderProps{Ref: ref}),
		flex.New(
			flex.Props{Gap: "small", Wrap: true},
			trigger("Object Style", ref.Open(success)),
			trigger("Function Style", ref.Open(failure)),
		),
	)
}

// Demo: stack
func Stack(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type options struct {
		Enabled   bool    `json:"enabled"`
		Threshold float64 `json:"threshold"`
	}
	const id = "message-stack-controls"
	initial := options{Enabled: true, Threshold: 3}
	preview := func(v options) templ.Component {
		var stack any = false
		if v.Enabled {
			stack = message.StackConfig{Threshold: option.Some(v.Threshold)}
		}
		ref := message.NewRef("demo-message-stack")
		return antgo.Group(
			message.NewHolder(message.HolderProps{Ref: ref, Stack: stack, Duration: option.Some[any](0)}),
			flex.New(
				flex.Props{Gap: "small"},
				trigger("Show Message", ref.Info("Hello, Ant Design!")),
				trigger("Destroy all", ref.Destroy()),
			),
		)
	}
	change, err := event.NewEndpoint[form.ValuesChange](
		"/actions/showcase/"+id,
		func(_ context.Context, e form.ValuesChange) (event.Result, error) {
			var values options
			if err := e.AllValues.Decode(&values); err != nil {
				return event.Result{}, err
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, preview(values))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return antgo.Group(
		form.New(
			form.Props[options]{
				Layout:         "vertical",
				Ref:            form.NewRef(id+"-controls", option.Some(initial)),
				OnValuesChange: change.Binding(),
			},
			form.Item(form.ItemProps{Name: form.Path("enabled"), Label: "Stack"}, switcher.New(switcher.Props{})),
			form.Item(
				form.ItemProps{Name: form.Path("threshold"), Label: "Threshold"},
				slider.New(slider.Props[float64]{Min: option.Some(1.0), Max: option.Some(10.0)}),
			),
		),
		antgo.Region(id, preview(initial)),
	), nil
}

func sequence(mux *http.ServeMux, app *antgo.App, id, label string, delay time.Duration, first, last event.Action) (templ.Component, error) {
	start, err := event.NewEndpoint[button.Click](
		"/actions/showcase/"+id,
		func(context.Context, button.Click) (event.Result, error) {
			timer := statistic.Timer(statistic.TimerProps{
				Props:    statistic.Props{Value: time.Now().Add(delay).UnixMilli(), Style: semantic.Style{"display": "none"}},
				Type:     statistic.CountDown,
				OnFinish: event.Do[struct{}](last),
			})
			return event.Result{Commands: []event.Command{event.Send(first)}, Fragments: []event.Fragment{event.Replace(id, timer)}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(start.Path(), app.EventHandler(start))
	return antgo.Group(button.New(button.Props{Type: button.Primary, OnClick: start.Binding()}, antgo.Text(label)), antgo.Region(id)), nil
}
