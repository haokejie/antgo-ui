package notificationdemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"time"
)

func trigger(text string, action event.Action) templ.Component {
	return button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](action)}, antgo.Text(text))
}

const description = "This is the content of the notification. This is the content of the notification. This is the content of the notification."

func notice() notification.Args {
	return notification.Args{Title: content.Text("Notification Title"), Description: content.Text(description)}
}

func positions(id, body string, placements ...notification.Placement) templ.Component {
	ref := notification.NewRef(id)
	var buttons []templ.Component
	for _, placement := range placements {
		label := string(placement)
		buttons = append(
			buttons,
			trigger(
				label,
				ref.Info(notification.Args{Title: content.Text("Notification " + label), Description: content.Text(body), Placement: placement}),
			),
		)
	}
	return antgo.Group(
		notification.NewHolder(notification.HolderProps{Ref: ref}),
		flex.New(flex.Props{Gap: "small", Wrap: true}, buttons...),
	)
}

// Demo: hooks
func Hooks() templ.Component {
	return positions("notification-hooks", "Hello, Ant Design!!", "topLeft", "topRight", "bottomLeft", "bottomRight")
}

// Demo: placement
func Placement() templ.Component {
	return positions("notification-placement", description, "top", "topLeft", "topRight", "bottom", "bottomLeft", "bottomRight")
}

// Demo: duration
func Duration() templ.Component {
	return trigger(
		"Open the notification box",
		notification.Open(notification.Args{
			Title:       content.Text("Notification Title"),
			Description: content.Text("I will never close automatically. This is a purposely very very long description that has many many characters and words."),
			Duration:    option.Some[any](0),
		}),
	)
}

// Demo: with-icon
func WithIcon() templ.Component {
	ref := notification.NewRef("notification-icons")
	return antgo.Group(
		notification.NewHolder(notification.HolderProps{Ref: ref}),
		flex.New(
			flex.Props{Gap: "small", Wrap: true},
			trigger("Success", ref.Success(notice())),
			trigger("Info", ref.Info(notice())),
			trigger("Warning", ref.Warning(notice())),
			trigger("Error", ref.Error(notice())),
		),
	)
}

// Demo: with-btn
func WithBtn() templ.Component {
	ref := notification.NewRef("notification-actions")
	k := key.String("notice-actions")
	args := notice()
	args.Key = k
	args.Actions = content.View(flex.New(
		flex.Props{Gap: "small"},
		button.New(
			button.Props{Type: button.Link, Size: "small", OnClick: event.Do[button.Click](ref.Destroy())},
			antgo.Text("Destroy All"),
		),
		button.New(
			button.Props{Type: button.Primary, Size: "small", OnClick: event.Do[button.Click](ref.Destroy(k))},
			antgo.Text("Confirm"),
		),
	))
	return antgo.Group(
		notification.NewHolder(notification.HolderProps{Ref: ref, Sources: []notification.Args{args}}),
		trigger("Open the notification box", ref.OpenSource(k)),
	)
}

// Demo: custom-icon
func CustomIcon() templ.Component {
	args := notice()
	ref := notification.NewRef("notification-smile")
	args.Key = key.String("custom-icon")
	args.Icon = content.View(icons.SmileOutlined())
	args.Styles = semantic.Styles{"icon": {"color": "#108ee9", "font-size": "28px"}}
	return antgo.Group(notification.NewHolder(notification.HolderProps{Ref: ref, Sources: []notification.Args{args}}), trigger("Open the notification box", ref.OpenSource(args.Key)))
}

// Demo: update
func Update() templ.Component {
	k := key.String("notification-updatable")
	return button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](
		notification.Open(notification.Args{Key: k, Title: content.Text("Notification Title"), Description: content.Text("description.")}),
		event.After(2*time.Second, notification.Open(notification.Args{Key: k, Title: content.Text("New Title"), Description: content.Text("New description.")})),
	)}, antgo.Text("Open the notification box"))
}

// Demo: show-with-progress
func ShowWithProgress() templ.Component {
	args := notice()
	args.ShowProgress = option.Some(true)
	args.PauseOnHover = option.Some(true)
	pause := trigger("Pause on hover", notification.Open(args))
	args.PauseOnHover = option.Some(false)
	return flex.New(flex.Props{Gap: "small", Wrap: true}, pause, trigger("Don’t pause on hover", notification.Open(args)))
}

// Demo: basic
func Basic() templ.Component {
	return trigger("Open the notification box", notification.Open(notice()))
}

// Demo: progress-color
func ProgressColor() templ.Component {
	const gradient = "linear-gradient(135deg,#6253e1,#04befe)"
	ref := notification.NewRef("notification-progress-color")
	return config.Provider(
		config.Props{Theme: &theme.Config{Components: map[string]theme.Component{"Notification": {Token: theme.Token{"progressBg": gradient}}}}},
		notification.NewHolder(notification.HolderProps{Ref: ref}),
		button.New(
			button.Props{
				Type:  button.Primary,
				Style: semantic.Style{"background": gradient},
				OnClick: event.Do[button.Click](ref.Open(notification.Args{
					Title:        content.Text("Customize progress bar color"),
					Description:  content.Text("You can use component token to customize the progress bar color"),
					ShowProgress: option.Some(true),
					Duration:     option.Some[any](20),
				})),
			},
			antgo.Text("Show custom progress color"),
		),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	ref := notification.NewRef("notification-styles")
	success := notice()
	success.Styles = semantic.Styles{
		"root": {
			"background-color": "#f6ffed",
			"border":           "2px solid #95de64",
			"border-radius":    "16px",
			"box-shadow":       "4px 4px 0 #d9f7be",
		},
		"icon":        {"color": "#237804"},
		"title":       {"color": "#237804", "font-weight": "600"},
		"description": {"color": "#3f6600"},
	}
	failure := notice()
	failure.ResolveSemantic = func(info semantic.Info) semantic.Slots {
		return semantic.Slots{Styles: semantic.Styles{
			"root":  {"background-color": "#fff2f0", "border": "2px solid #ff7875", "border-radius": "16px"},
			"title": {"color": "#a8071a"},
		}}
	}
	return antgo.Group(
		notification.NewHolder(notification.HolderProps{Ref: ref}),
		flex.New(
			flex.Props{Gap: "small", Wrap: true},
			trigger("Object Style", ref.Success(success)),
			trigger("Function Style", ref.Error(failure)),
		),
	)
}

// Demo: stack
func Stack() templ.Component {
	ref := notification.NewRef("demo-notification-stack")
	enabled := state.Bind(state.New("notification-stack-enabled", true))
	threshold := state.Bind(state.New("notification-stack-threshold", 3.0))
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		notification.NewHolder(notification.HolderProps{Ref: ref, BindStack: enabled, BindThreshold: threshold, Duration: option.Some[any](0)}),
		flex.New(flex.Props{Gap: "small", Align: "center"}, antgo.Text("Stack"), switcher.New(switcher.Props{Bind: enabled, Attrs: templ.Attributes{"aria-label": "Stack"}})),
		antgo.Text("Threshold"),
		slider.New(slider.Props[float64]{Bind: threshold, Min: option.Some(1.0), Max: option.Some(10.0), AriaLabelForHandle: "Threshold"}),
		flex.New(flex.Props{Gap: "small", Wrap: true}, trigger("Show Notification", ref.Info(notification.Args{Title: content.Text("Notification Title"), Description: content.Text(description)})), trigger("Destroy all", ref.Destroy())),
	)
}
