package modaldemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/statistic"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strconv"
	"time"
)

func trigger(text string, action event.Action) templ.Component {
	return button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](action)}, antgo.Text(text))
}

func paragraphs() templ.Component {
	p := element.New("p", element.Props{}, antgo.Text("Some contents..."))
	return antgo.Group(p, p, p)
}

func show(id, label string, p modal.Props, body ...templ.Component) templ.Component {
	open := state.New("modal-"+id, false)
	close := event.Do[event.DOMEvent](state.Set(open, false))
	p.Bind = state.Bind(open)
	p.OnOk = close
	p.OnCancel = close
	if len(body) == 0 {
		body = []templ.Component{paragraphs()}
	}
	return antgo.Group(trigger(label, state.Set(open, true)), modal.New(p, body...))
}

// Demo: basic
func Basic() templ.Component {
	return show("basic", "Open Modal", modal.Props{Title: content.Text("Basic Modal")})
}

// Demo: async
func Async(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "modal-confirm-async"
	var ok event.Binding[event.DOMEvent]
	var open event.Binding[button.Click]
	var cancel event.Binding[event.DOMEvent]
	showDialog := func(active, loading bool) templ.Component {
		text := "Content of the modal"
		if loading {
			text = "The modal will be closed after two seconds"
		}
		return antgo.Group(
			button.New(button.Props{Type: button.Primary, OnClick: open}, antgo.Text("Open Modal with async logic")),
			modal.New(modal.Props{
				Open:           option.Some(active),
				Title:          content.Text("Title"),
				ConfirmLoading: loading,
				OnOk:           ok,
				OnCancel:       cancel,
			}, antgo.Text(text)),
		)
	}
	done, err := update(mux, app, id+"-done", id, func(struct{}) templ.Component { return showDialog(false, false) })
	if err != nil {
		return nil, err
	}
	open, err = update(mux, app, id+"-open", id, func(button.Click) templ.Component { return showDialog(true, false) })
	if err != nil {
		return nil, err
	}
	cancel, err = update(mux, app, id+"-cancel", id, func(event.DOMEvent) templ.Component { return showDialog(false, false) })
	if err != nil {
		return nil, err
	}
	ok, err = update(
		mux,
		app,
		id+"-ok",
		id,
		func(event.DOMEvent) templ.Component {
			timer := statistic.Timer(statistic.TimerProps{
				Props:    statistic.Props{Value: time.Now().Add(2 * time.Second).UnixMilli(), Style: semantic.Style{"display": "none"}},
				Type:     statistic.CountDown,
				OnFinish: done,
			})
			return antgo.Group(showDialog(true, true), timer)
		},
	)
	if err != nil {
		return nil, err
	}
	return antgo.Region(id, showDialog(false, false)), nil
}

// Demo: footer
func Footer() templ.Component {
	open := state.New("modal-footer", false)
	close := event.Do[button.Click](state.Set(open, false))
	footer := flex.New(
		flex.Props{Justify: "flex-end", Gap: "small", Wrap: true},
		button.New(button.Props{OnClick: close}, antgo.Text("Return")),
		button.New(button.Props{Type: button.Primary, OnClick: close}, antgo.Text("Submit")),
		button.New(
			button.Props{Type: button.Primary, Href: "https://google.com", Target: "_blank", OnClick: close},
			antgo.Text("Search on Google"),
		),
	)
	return antgo.Group(
		trigger("Open Modal with customized footer", state.Set(open, true)),
		modal.New(
			modal.Props{
				Title:    content.Text("Title"),
				Bind:     state.Bind(open),
				Footer:   content.View(footer),
				OnCancel: event.Do[event.DOMEvent](state.Set(open, false)),
			},
			paragraphs(),
		),
	)
}

// Demo: mask
func Mask() templ.Component {
	var buttons []templ.Component
	for _, item := range []struct {
		label string
		mask  any
	}{{"Blur mask", modal.MaskConfig{Blur: option.Some(true)}}, {"Dimmed mask", true}, {"No mask", false}} {
		buttons = append(
			buttons,
			trigger(
				item.label,
				modal.Confirm(modal.MethodProps{
					Props:   modal.Props{Title: content.Text("Title"), Mask: item.mask},
					Content: content.Text("Some contents..."),
				}),
			),
		)
	}
	return flex.New(flex.Props{Wrap: true, Gap: "small"}, buttons...)
}

// Demo: footer-render
func FooterRender() templ.Component {
	footer := func(info modal.FooterRenderInfo) content.Node {
		return content.View(antgo.Group(button.New(button.Props{}, antgo.Text("Custom Button")), info.CancelBtn(), info.OkBtn()))
	}
	return flex.New(
		flex.Props{Gap: "small", Wrap: true},
		show("custom-footer", "Open Modal", modal.Props{Title: content.Text("Title"), FooterRender: footer}),
		trigger(
			"Open Modal Confirm",
			modal.Confirm(modal.MethodProps{
				Props:   modal.Props{Title: content.Text("Title"), FooterRender: footer},
				Content: content.Text("Some contents..."),
			}),
		),
	)
}

// Demo: hooks
func Hooks() templ.Component {
	ref := modal.NewRef("modal-hook-examples")
	p := modal.MethodProps{
		Props:   modal.Props{Title: content.Text("Use Hook!")},
		Content: content.Text("Reachable: Light · Unreachable: null"),
	}
	return antgo.Group(
		modal.NewHolder(modal.HolderProps{Ref: ref}),
		flex.New(
			flex.Props{Gap: "small", Wrap: true},
			trigger("Confirm", ref.Confirm(p)),
			trigger("Warning", ref.Warning(p)),
			trigger("Info", ref.Info(p)),
			trigger("Error", ref.Error(p)),
			trigger("Success", ref.Success(p)),
		),
	)
}

// Demo: locale
func Locale() templ.Component {
	p := modal.Props{Title: content.Text("Modal"), OkText: content.Text("确认"), CancelText: content.Text("取消")}
	first := show("locale", "Modal", p)
	p.Title = content.Text("Confirm")
	return flex.New(
		flex.Props{Gap: "small"},
		first,
		trigger("Confirm", modal.Confirm(modal.MethodProps{Props: p, Content: content.Text("Bla bla ...")})),
	)
}

// Demo: manual
func Manual(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "modal-countdown"
	k := key.String("countdown")
	tick := make([]event.Binding[struct{}], 6)
	render := func(seconds int) templ.Component {
		if seconds == 0 {
			return templ.NopComponent
		}
		return statistic.Timer(statistic.TimerProps{
			Props:    statistic.Props{Value: time.Now().Add(time.Second).UnixMilli(), Style: semantic.Style{"display": "none"}},
			Type:     statistic.CountDown,
			OnFinish: tick[seconds-1],
		})
	}
	step := func(seconds int) event.Result {
		command := modal.Destroy(k)
		if seconds > 0 {
			command = modal.Success(modal.MethodProps{
				Key:     k,
				Props:   modal.Props{Title: content.Text("This is a notification message")},
				Content: content.Text(fmt.Sprintf("This modal will be destroyed after %d second.", seconds)),
			})
		}
		return event.Result{Commands: []event.Command{command}, Fragments: []event.Fragment{event.Replace(id, render(seconds))}}
	}
	for i := range 5 {
		endpoint, err := event.NewEndpoint[struct{}](
			"/actions/showcase/"+id+"-"+strconv.Itoa(i),
			func(context.Context, struct{}) (event.Result, error) { return step(i), nil },
			event.WithRegions(id),
		)
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		tick[i] = endpoint.Binding()
	}
	start, err := event.NewEndpoint[button.Click](
		"/actions/showcase/"+id,
		func(context.Context, button.Click) (event.Result, error) { return step(5), nil },
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(start.Path(), app.EventHandler(start))
	return antgo.Group(button.New(button.Props{OnClick: start.Binding()}, antgo.Text("Open modal to close in 5s")), antgo.Region(id)), nil
}

// Demo: position
func Position() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Align: "start", Gap: "medium"},
		show(
			"top",
			"Display a modal dialog at 20px to Top",
			modal.Props{Title: content.Text("20px to Top"), Style: semantic.Style{"top": "20px"}},
		),
		show(
			"center",
			"Vertically centered modal dialog",
			modal.Props{Title: content.Text("Vertically centered modal dialog"), Centered: option.Some(true)},
		),
	)
}

// Demo: button-props
func ButtonProps() templ.Component {
	return show(
		"buttons",
		"Open Modal with customized button props",
		modal.Props{
			Title:             content.Text("Basic Modal"),
			OkButtonProps:     &button.Props{Disabled: option.Some(true)},
			CancelButtonProps: &button.Props{Disabled: option.Some(true)},
		},
	)
}

// Demo: modal-render
func ModalRender() templ.Component {
	return show(
		"draggable",
		"Open Draggable Modal",
		modal.Props{
			Title: content.Text("Draggable Modal"),
			ModalRender: func(info modal.RenderInfo) content.Node {
				return content.View(element.New("div", element.Props{Class: "showcase-movable-dialog"}, info.Origin.Component()))
			},
		},
		antgo.Text("Just don't learn physics at school and your life will be full of magic and miracles."),
	)
}

// Demo: width
func Width() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Align: "start", Gap: "medium"},
		show("width", "Open Modal of 1000px width", modal.Props{Width: 1000, Title: content.Text("Modal 1000px width")}),
		show(
			"responsive",
			"Open Modal of responsive width",
			modal.Props{
				Title: content.Text("Modal responsive width"),
				Width: map[string]any{"xs": "90%", "sm": "80%", "md": "70%", "lg": "60%", "xl": "50%", "xxl": "40%"},
			},
		),
	)
}

// Demo: static-info
func StaticInfo() templ.Component {
	p := modal.MethodProps{
		Props:   modal.Props{Title: content.Text("This is a notification message")},
		Content: content.Text("some messages...some messages..."),
	}
	return flex.New(
		flex.Props{Gap: "small", Wrap: true},
		trigger("Info", modal.Info(p)),
		trigger("Success", modal.Success(p)),
		trigger("Error", modal.Error(p)),
		trigger("Warning", modal.Warning(p)),
	)
}

// Demo: confirm
func Confirm(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	done, err := event.NewEndpoint[modal.MethodAction](
		"/actions/showcase/modal-promise",
		func(ctx context.Context, _ modal.MethodAction) (event.Result, error) {
			select {
			case <-ctx.Done():
				return event.Result{}, ctx.Err()
			case <-time.After(time.Second):
				return event.Result{}, nil
			}
		},
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(done.Path(), app.EventHandler(done))
	p := modal.MethodProps{
		Props:   modal.Props{Title: content.Text("Do you want to delete these items?")},
		Content: content.Text("Some descriptions"),
	}
	confirm := trigger("Confirm", modal.Confirm(p))
	p.Content = content.Text("When clicked the OK button, this dialog will be closed after 1 second")
	p.OnOk = done.Binding()
	promise := trigger("With promise", modal.Confirm(p))
	danger := modal.MethodProps{
		Props: modal.Props{
			Title:         content.Text("Are you sure delete this task?"),
			OkText:        content.Text("Yes"),
			CancelText:    content.Text("No"),
			OkButtonProps: &button.Props{Danger: true},
		},
		Content: content.Text("Some descriptions"),
	}
	remove := trigger("Delete", modal.Confirm(danger))
	danger.OkButtonProps = &button.Props{Disabled: option.Some(true)}
	return flex.New(
		flex.Props{Gap: "small", Wrap: true},
		confirm,
		promise,
		remove,
		trigger("With extra props", modal.Confirm(danger)),
	), nil
}

// Demo: confirm-router
func ConfirmRouter() templ.Component {
	var actions []event.Action
	for i := range 3 {
		actions = append(
			actions,
			modal.Confirm(modal.MethodProps{
				Key:     key.String(fmt.Sprintf("router-%d", i)),
				Props:   modal.Props{Title: content.Text("Confirm"), OkText: content.Text("Destroy all")},
				Content: content.Text("Click OK to destroy all dialogs."),
				OnOk:    event.Do[modal.MethodAction](modal.DestroyAll()),
			}),
		)
	}
	return button.New(button.Props{OnClick: event.Do[button.Click](actions...)}, antgo.Text("Confirm"))
}

// Demo: style-class
func StyleClass() templ.Component {
	text := antgo.Text("Following the Ant Design specification, we developed a React UI library antd that contains a set of high quality components and demos for building rich, interactive user interfaces.")
	return flex.New(
		flex.Props{Gap: "small", Wrap: true},
		show(
			"object",
			"Object styles",
			modal.Props{
				Title:  content.Text("Object styles"),
				Styles: semantic.Styles{"header": {"background-color": "#e6f4ff", "padding": "12px"}, "body": {"line-height": "28px"}},
			},
			text,
		),
		show(
			"function",
			"Function styles",
			modal.Props{
				Title: content.Text("Function styles"),
				ResolveSemantic: func(info semantic.Info) semantic.Slots {
					return semantic.Slots{Styles: semantic.Styles{"header": {"background-color": "#f6ffed", "padding": "12px"}, "body": {"line-height": "28px"}}}
				},
			},
			text,
		),
	)
}

// Demo: loading
func Loading(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "modal-loading-preview"
	var start event.Binding[button.Click]
	show := func(loading bool) templ.Component {
		open := state.New(id+"-open", true)
		return modal.New(
			modal.Props{
				Title:    content.Text("Loading Modal"),
				Loading:  loading,
				Bind:     state.Bind(open),
				OnCancel: event.Do[event.DOMEvent](state.Set(open, false)),
				OnOk:     event.Do[event.DOMEvent](state.Set(open, false)),
			},
			button.New(button.Props{Type: button.Primary, OnClick: start}, antgo.Text("Reload")),
			paragraphs(),
		)
	}
	done, err := update(mux, app, id+"-done", id, func(struct{}) templ.Component { return show(false) })
	if err != nil {
		return nil, err
	}
	start, err = update(
		mux,
		app,
		id,
		id,
		func(button.Click) templ.Component {
			timer := statistic.Timer(statistic.TimerProps{
				Props:    statistic.Props{Value: time.Now().Add(2 * time.Second).UnixMilli(), Style: semantic.Style{"display": "none"}},
				Type:     statistic.CountDown,
				OnFinish: done,
			})
			return antgo.Group(show(true), timer)
		},
	)
	if err != nil {
		return nil, err
	}
	return antgo.Group(button.New(button.Props{Type: button.Primary, OnClick: start}, antgo.Text("Open Modal")), antgo.Region(id)), nil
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
