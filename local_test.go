package antgo_test

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/steps"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
)

func TestLocalViewInitialState(t *testing.T) {
	busy := state.New("busy", true)
	title := state.New("caption", "<em>waiting</em>")
	page, err := newApp(t).Prepare(t.Context(), antgo.PageProps{}, antgo.Group(
		antgo.ShowWhen(state.Not(busy), antgo.Text("ready")),
		button.New(button.Props{LoadingWhen: state.Truth(busy)}, antgo.TextBind(state.Bind(title)))))
	if err != nil {
		t.Fatal(err)
	}
	output := html(t, page.Body())
	for _, fragment := range []string{`data-antgo-component="stateview"`, ` hidden>ready`, "&lt;em&gt;waiting&lt;/em&gt;", "ant-btn-loading"} {
		if !strings.Contains(output, fragment) {
			t.Errorf("missing %q", fragment)
		}
	}
}

func TestInvalidLocalBindings(t *testing.T) {
	app := newApp(t)
	flag := state.New("flag", true)
	test := state.Truth(flag)
	for name, child := range map[string]templ.Component{
		"missing condition": antgo.ShowWhen(state.Condition{}),
		"missing text":      antgo.TextBind(state.Binding[string]{}),
		"button":            button.New(button.Props{LoadingWhen: test, Loading: button.LoadingConfig{Active: true}}),
		"message":           message.NewHolder(message.HolderProps{Ref: message.NewRef("m"), BindStack: state.Bind(flag), Stack: false}),
		"notification":      notification.NewHolder(notification.HolderProps{Ref: notification.NewRef("n"), BindStack: state.Bind(flag), Stack: true}),
		"slider":            slider.New(slider.Props[[]float64]{Range: true, Disabled: true, HandleDisabledWhen: []state.Condition{test}}),
		"tooltip":           tooltip.New(tooltip.Props{Arrow: option.Some(true), ArrowWhen: test}, antgo.Text("test")),
		"steps":             steps.New(steps.Props{BindItemCount: state.Bind(state.New("total", 1.5)), Items: make([]steps.Item, 2)}),
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := app.Prepare(t.Context(), antgo.PageProps{}, child); err == nil {
				t.Fatal("invalid declaration accepted")
			}
		})
	}
}

func TestLocalActionValidation(t *testing.T) {
	n := state.New("number", 1)
	update := state.Update(n, expr.Call("add", expr.Value(), expr.Literal(1)))
	app := newApp(t)
	render := func(a event.Action) error {
		_, err := app.Prepare(t.Context(), antgo.PageProps{}, button.New(button.Props{OnClick: event.Do[button.Click](a)}, antgo.Text("test")))
		return err
	}
	if err := render(event.After(time.Second, update)); err != nil {
		t.Fatal(err)
	}
	for i, a := range []event.Action{
		state.Update(n, expr.Expression{}), state.Update(n, expr.Item()),
		event.After(0, update), event.After(time.Microsecond, update), event.After(25*24*time.Hour, update), event.After(time.Second), event.After(time.Second, event.After(time.Second, update)),
	} {
		if err := render(a); err == nil {
			t.Errorf("invalid action %d accepted", i)
		}
	}
	if _, err := event.Do[struct{}](event.After(time.Second)).JSON(context.Background()); err == nil {
		t.Fatal("empty After accepted")
	}
}
