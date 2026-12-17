package alertdemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
)

// Demo: basic
func Basic() templ.Component {
	return alert.New(alert.Props{Title: content.Text("Success Text"), Type: "success"})
}

// Demo: style
func Style() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		alert.New(alert.Props{Title: content.Text("Success Text"), Type: "success"}),
		alert.New(alert.Props{Title: content.Text("Info Text"), Type: "info"}),
		alert.New(alert.Props{Title: content.Text("Warning Text"), Type: "warning"}),
		alert.New(alert.Props{Title: content.Text("Error Text"), Type: "error"}),
	)
}

// Demo: filled
func Filled() templ.Component {
	return alert.New(alert.Props{Title: content.Text("Info Text"), Type: "info", Variant: "filled"})
}

// Demo: closable
func Closable() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		alert.New(alert.Props{Title: content.Text("Warning Title"), Type: "warning", Closable: option.Some(true)}),
		alert.New(alert.Props{Title: content.Text("Success Title"), Type: "success", Closable: option.Some(true)}),
		alert.New(alert.Props{Title: content.Text("Info Title"), Type: "info", Closable: option.Some(true)}),
		alert.New(alert.Props{Title: content.Text("Error Title"), Type: "error", Closable: option.Some(true)}),
	)
}

// Demo: description
func Description() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		alert.New(alert.Props{
			Title:       content.Text("Success Text"),
			Description: content.Text("Success Description Success Description Success Description"),
			Type:        "success",
		}),
		alert.New(alert.Props{
			Title:       content.Text("Info Text"),
			Description: content.Text("Info Description Info Description Info Description Info Description"),
			Type:        "info",
		}),
		alert.New(alert.Props{
			Title:       content.Text("Warning Text"),
			Description: content.Text("Warning Description Warning Description Warning Description Warning Description"),
			Type:        "warning",
		}),
		alert.New(alert.Props{
			Title:       content.Text("Error Text"),
			Description: content.Text("Error Description Error Description Error Description Error Description"),
			Type:        "error",
		}),
	)
}

// Demo: icon
func Icon() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		alert.New(alert.Props{Title: content.Text("Success Tips"), Type: "success", ShowIcon: option.Some(true)}),
		alert.New(alert.Props{Title: content.Text("Informational Notes"), Type: "info", ShowIcon: option.Some(true)}),
		alert.New(alert.Props{
			Title:    content.Text("Warning"),
			Type:     "warning",
			Closable: option.Some(true),
			ShowIcon: option.Some(true),
		}),
		alert.New(alert.Props{Title: content.Text("Error"), Type: "error", ShowIcon: option.Some(true)}),
		alert.New(alert.Props{
			Title:       content.Text("Success Tips"),
			Description: content.Text("Detailed description and advice about successful copywriting."),
			Type:        "success",
			ShowIcon:    option.Some(true),
		}),
		alert.New(alert.Props{
			Title:       content.Text("Informational Notes"),
			Description: content.Text("Additional description and information about copywriting."),
			Type:        "info",
			ShowIcon:    option.Some(true),
		}),
		alert.New(alert.Props{
			Title:       content.Text("Warning"),
			Description: content.Text("This is a warning notice about copywriting."),
			Type:        "warning",
			Closable:    option.Some(true),
			ShowIcon:    option.Some(true),
		}),
		alert.New(alert.Props{
			Title:       content.Text("Error"),
			Description: content.Text("This is an error message about copywriting."),
			Type:        "error",
			ShowIcon:    option.Some(true),
		}),
	)
}

// Demo: banner
func Banner() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		alert.New(alert.Props{Title: content.Text("Warning text"), Banner: true}),
		alert.New(alert.Props{
			Title:    content.Text("Very long warning text warning text text text text text text text"),
			Closable: option.Some(true),
			Banner:   true,
		}),
		alert.New(alert.Props{Title: content.Text("Warning text without icon"), ShowIcon: option.Some(false), Banner: true}),
		alert.New(alert.Props{Type: "error", Title: content.Text("Error text"), Banner: true}),
	)
}

// Demo: loop-banner
func LoopBanner() templ.Component {
	return alert.New(alert.Props{
		Banner: true,
		Title: content.View(element.New(
			"div",
			element.Props{Class: "showcase-marquee"},
			antgo.Text("I can be a React component, multiple React components, or just some text."),
		)),
	})
}

// Demo: smooth-closed
func SmoothClosed(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	visible := state.New("alert-visible", true)
	example := alert.New(alert.Props{
		Title:      content.Text("Alert Message Text"),
		Type:       alert.Success,
		Closable:   option.Some(true),
		AfterClose: event.Do[struct{}](state.Set(visible, false)),
	})
	restore, err := update(mux, app, "alert-restore", "alert-example", func(switcher.Change) templ.Component { return example })
	if err != nil {
		return nil, err
	}
	return antgo.Group(
		antgo.Region("alert-example", example),
		element.New("p", element.Props{}, antgo.Text("click the close button to see the effect")),
		switcher.New(switcher.Props{
			Attrs:        templ.Attributes{"aria-label": "Alert visibility"},
			DisabledWhen: state.Truth(visible),
			Bind:         state.Bind(visible),
			OnChange:     restore,
		}),
	), nil
}

// Demo: error-boundary
func ErrorBoundary(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	fail, err := update(
		mux,
		app,
		"alert-fail",
		"alert-boundary",
		func(button.Click) templ.Component {
			return alert.ErrorBoundary(alert.BoundaryProps{Error: errors.New("An Uncaught Error")})
		},
	)
	if err != nil {
		return nil, err
	}
	return antgo.Region(
		"alert-boundary",
		alert.ErrorBoundary(
			alert.BoundaryProps{},
			button.New(button.Props{Danger: true, OnClick: fail}, antgo.Text("Click to throw an error")),
		),
	), nil
}

// Demo: action
func Action() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		alert.New(alert.Props{
			Title:    content.Text("Success Tips"),
			Type:     alert.Success,
			ShowIcon: option.Some(true),
			Closable: option.Some(true),
			Action:   content.View(button.New(button.Props{Size: "small", Type: button.Text}, antgo.Text("UNDO"))),
		}),
		alert.New(alert.Props{
			Title:       content.Text("Error Text"),
			Description: content.Text("Error Description Error Description Error Description Error Description"),
			Type:        alert.Error,
			ShowIcon:    option.Some(true),
			Action:      content.View(button.New(button.Props{Size: "small", Danger: true}, antgo.Text("Detail"))),
		}),
		alert.New(alert.Props{
			Title:    content.Text("Warning Text"),
			Type:     alert.Warning,
			Closable: option.Some(true),
			Action:   content.View(button.New(button.Props{Size: "small", Type: button.Text}, antgo.Text("Done"))),
		}),
		alert.New(alert.Props{
			Title:       content.Text("Info Text"),
			Description: content.Text("Info Description Info Description Info Description Info Description"),
			Type:        alert.Info,
			Closable:    option.Some(true),
			Action: content.View(flex.New(
				flex.Props{Orientation: flex.Vertical, Gap: "small", Style: semantic.Style{"min-width": "80px"}},
				button.New(button.Props{Type: button.Primary, Block: true, Size: "small"}, antgo.Text("Accept")),
				button.New(button.Props{Danger: true, Ghost: true, Block: true, Size: "small"}, antgo.Text("Decline")),
			)),
		}),
	)
}

// Demo: custom-title-alignment
func CustomTitleAlignment() templ.Component {
	p := alert.Props{
		Title:    content.Text("Long alert title wraps to multiple lines when the alert container is narrow enough."),
		Type:     alert.Info,
		ShowIcon: option.Some(true),
		Closable: option.Some(true),
		Styles: semantic.Styles{
			"root":    {"align-items": "flex-start"},
			"icon":    {"margin-block-start": "4px"},
			"actions": {"margin-block-start": "-1px"},
			"close":   {"margin-block-start": "5px"},
		},
	}
	first := alert.New(p)
	p.Type = alert.Success
	p.Action = content.View(button.New(button.Props{Size: "small", Type: button.Text}, antgo.Text("Action")))
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "middle", Style: semantic.Style{"width": "360px", "max-width": "100%"}},
		first,
		alert.New(p),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	style := semantic.Style{"border": "2px dashed #ccc", "border-radius": "8px", "padding": "12px"}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "medium"},
		alert.New(alert.Props{
			Type:     alert.Info,
			Title:    content.Text("Object styles"),
			ShowIcon: option.Some(true),
			Style:    style,
			Styles:   semantic.Styles{"icon": {"font-size": "18px"}, "section": {"font-weight": "500"}},
			Action:   content.View(button.New(button.Props{Size: "small"}, antgo.Text("Action"))),
		}),
		alert.New(alert.Props{
			Type:     alert.Success,
			Title:    content.Text("Function styles"),
			ShowIcon: option.Some(true),
			Style:    style,
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				if info.Props.(alert.Props).Type == alert.Success {
					return semantic.Slots{Styles: semantic.Styles{
						"root": {"background-color": "rgba(82,196,26,0.1)", "border-color": "#b7eb8f"},
						"icon": {"color": "#52c41a"},
					}}
				}
				return semantic.Slots{}
			},
		}),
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
