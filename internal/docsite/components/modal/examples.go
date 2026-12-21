package modaldemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/skeleton"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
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
func Async() templ.Component {
	return confirmDialog("modal-confirm-async", "Open Modal with async logic", false)
}

// Demo: footer
func Footer() templ.Component {
	return confirmDialog("modal-footer", "Open Modal with customized footer", true)
}

func confirmDialog(id, label string, custom bool) templ.Component {
	open, busy := state.New(id+"-open", false), state.New(id+"-busy", false)
	close, reset := state.Set(open, false), state.Set(busy, false)
	back, confirm, delay := "取消", "确定", 2*time.Second
	body := antgo.Group(antgo.ShowWhen(state.Not(busy), antgo.Text("Content of the modal")), antgo.ShowWhen(state.Truth(busy), antgo.Text("The modal will be closed after two seconds")))
	if custom {
		back, confirm, delay = "Return", "Submit", 3*time.Second
		body = paragraphs()
	}
	submit := event.Do[button.Click](state.Set(busy, true), event.After(delay, close, reset))
	action := button.Props{Type: button.Primary, OnClick: submit, LoadingWhen: state.Truth(busy)}
	buttons := []templ.Component{
		button.New(button.Props{OnClick: event.Do[button.Click](close, reset)}, antgo.Text(back)),
		button.New(action, antgo.Text(confirm)),
	}
	if custom {
		action.Href, action.Target = "https://google.com", "_blank"
		buttons = append(buttons, button.New(action, antgo.Text("Search on Google")))
	}
	return antgo.Group(trigger(label, state.Set(open, true)), modal.New(modal.Props{
		Title: content.Text("Title"), Bind: state.Bind(open), OnCancel: event.Do[event.DOMEvent](close, reset), DestroyOnHidden: option.Some(true),
		Footer: content.View(antgo.Group(buttons...))}, body))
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
func Manual() templ.Component {
	k := key.String("countdown")
	notice := func(seconds int) event.Command {
		return modal.Success(modal.MethodProps{Key: k, Props: modal.Props{Title: content.Text("This is a notification message")}, Content: content.Text(fmt.Sprintf("This modal will be destroyed after %d second.", seconds))})
	}
	actions := []event.Action{notice(5)}
	for tick := 1; tick < 5; tick++ {
		actions = append(actions, event.After(time.Duration(tick)*time.Second, notice(5-tick)))
	}
	actions = append(actions, event.After(5*time.Second, modal.Destroy(k)))
	return button.New(button.Props{OnClick: event.Do[button.Click](actions...)}, antgo.Text("Open modal to close in 5s"))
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
			Title:      content.Text("Draggable Modal"),
			ClassNames: semantic.ClassNames{"header": "demo-modal-drag-handle"},
			ModalRender: func(info modal.RenderInfo) content.Node {
				return content.View(element.New("div", element.Props{Class: "demo-modal-movable"}, info.Origin.Component()))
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
func Loading() templ.Component {
	const id = "modal-loading-preview"
	open := state.New(id+"-open", false)
	first, again := state.New(id+"-pending", false), state.New(id+"-reloading", false)
	load := event.Do[button.Click](state.Set(open, true), state.Set(again, false), state.Set(first, true), event.After(2*time.Second, state.Set(first, false)))
	reload := event.Do[button.Click](state.Set(again, true), event.After(2*time.Second, state.Set(again, false)))
	placeholder := skeleton.New(skeleton.Props{Active: true, Title: false, Paragraph: skeleton.ParagraphConfig{Rows: option.Some(4)}})
	return antgo.Group(
		button.New(button.Props{Type: button.Primary, OnClick: load}, antgo.Text("Open Modal")),
		modal.New(modal.Props{Title: content.Text("Loading Modal"), Bind: state.Bind(open), ForceRender: true, Footer: content.Null(), OnCancel: event.Do[event.DOMEvent](state.Set(open, false))},
			antgo.ShowWhen(state.Any(state.Truth(first), state.Truth(again)), placeholder),
			antgo.ShowWhen(state.All(state.Not(first), state.Not(again)), paragraphs(), flex.New(flex.Props{Justify: "flex-end"}, button.New(button.Props{Type: button.Primary, OnClick: reload}, antgo.Text("Reload"))))))
}
