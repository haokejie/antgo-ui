package messagedemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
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
func Update() templ.Component {
	k := key.String("message-updatable")
	return button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](
		message.Loading(message.Args{Key: k, Content: content.Text("Loading...")}),
		event.After(time.Second, message.Success(message.Args{Key: k, Content: content.Text("Loaded!"), Duration: option.Some[any](2)})),
	)}, antgo.Text("Open the message box"))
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
func Stack() templ.Component {
	ref := message.NewRef("demo-message-stack")
	enabled := state.Bind(state.New("message-stack-enabled", true))
	threshold := state.Bind(state.New("message-stack-threshold", 3.0))
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		message.NewHolder(message.HolderProps{Ref: ref, BindStack: enabled, BindThreshold: threshold, Duration: option.Some[any](0)}),
		flex.New(flex.Props{Gap: "small", Align: "center"}, antgo.Text("Stack"), switcher.New(switcher.Props{Bind: enabled, Attrs: templ.Attributes{"aria-label": "Stack"}})),
		antgo.Text("Threshold"),
		slider.New(slider.Props[float64]{Bind: threshold, Min: option.Some(1.0), Max: option.Some(10.0), AriaLabelForHandle: "Threshold"}),
		flex.New(flex.Props{Gap: "small", Wrap: true}, trigger("Show Message", ref.Info("Hello, Ant Design!")), trigger("Destroy all", ref.Destroy())),
	)
}
