package appdemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	appui "github.com/haokejie/antgo-ui/components/app"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
)

func trigger(text string, action event.Action) templ.Component {
	return button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](action)}, antgo.Text(text))
}

// Demo: basic
func Basic() templ.Component {
	ref := appui.NewRef("app-basic-example")
	services := ref.Instance()
	return appui.New(
		appui.Props{Ref: ref},
		flex.New(
			flex.Props{Gap: "small", Wrap: true},
			trigger("Open message", services.Message.Success("Success!")),
			trigger(
				"Open modal",
				services.Modal.Warning(modal.MethodProps{
					Props:   modal.Props{Title: content.Text("This is a warning message")},
					Content: content.Text("some messages...some messages..."),
				}),
			),
			trigger(
				"Open notification",
				services.Notification.Info(notification.Args{
					Title:       content.Text("Notification topLeft"),
					Description: content.Text("Hello, Ant Design!!"),
					Placement:   notification.TopLeft,
				}),
			),
		),
	)
}

// Demo: config
func Config() templ.Component {
	ref := appui.NewRef("app-config-example")
	services := ref.Instance()
	return appui.New(
		appui.Props{
			Ref:          ref,
			Message:      &appui.MessageConfig{MaxCount: option.Some(1.0)},
			Notification: &appui.NotificationConfig{Placement: option.Some(notification.BottomLeft)},
		},
		flex.New(
			flex.Props{Gap: "small", Wrap: true},
			trigger("Message for only one", services.Message.Success("Success!")),
			trigger(
				"Notification for bottomLeft",
				services.Notification.Info(notification.Args{Title: content.Text("Notification"), Description: content.Text("Hello, Ant Design!!")}),
			),
		),
	)
}
