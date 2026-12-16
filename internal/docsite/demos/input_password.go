package demos

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
)

type InputPasswordBindings struct {
	visible event.Binding[input.VisibilityChange]
	result  state.Ref[string]
}

func InputPasswordEndpoints(mux *http.ServeMux, app *antgo.App) (InputPasswordBindings, error) {
	result := state.New("password72-result", "尚未切换")
	endpoint, err := event.NewEndpoint[input.VisibilityChange]("/actions/password72-visible", func(_ context.Context, change input.VisibilityChange) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(result, fmt.Sprintf("visible: %t", change.Visible)))}}, nil
	})
	if err != nil {
		return InputPasswordBindings{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return InputPasswordBindings{visible: endpoint.Binding(), result: result}, nil
}
func InputPasswords(b InputPasswordBindings) Scenario {
	disabled := state.New("password72-disabled", false)
	visible := state.New("password72-visible", false)
	ref := input.NewRef("password72-default")
	renderer := func(show bool) content.Node {
		if show {
			return content.Text("隐藏")
		}
		return content.Text("显示")
	}
	return Scenario{ID: "input-password-demo", Title: "Password 密码显隐", Description: "点击或键盘切换显隐，保留输入值与选区；只读仍允许显隐。受控显隐使用独立布尔模型，Form 字段继续拥有密码值。", Wide: true, Content: flex.New(flex.Props{Orientation: flex.Vertical, Gap: 12},
		checkbox.New(checkbox.Props{ID: "password72-disabled", Bind: state.Bind(disabled)}, antgo.Text("禁用密码输入与显隐")),
		input.Password(input.PasswordProps{Props: input.Props{Ref: ref, Placeholder: "输入密码后切换显隐", AllowClear: true, DisabledWhen: state.Truth(disabled), Attrs: templ.Attributes{"aria-label": "密码显隐"}}, VisibilityToggle: input.VisibilityToggle{OnVisibleChange: b.visible}}),
		input.Password(input.PasswordProps{Props: input.Props{ID: "password72-controlled", Placeholder: "由布尔模型控制显隐", DisabledWhen: state.Truth(disabled), Attrs: templ.Attributes{"aria-label": "受控密码显隐"}}, VisibilityToggle: input.VisibilityToggle{Bind: state.Bind(visible), OnVisibleChange: b.visible}}),
		checkbox.New(checkbox.Props{ID: "password72-visibility", Bind: state.Bind(visible)}, antgo.Text("显示受控密码")),
		input.Password(input.PasswordProps{Props: input.Props{ID: "password72-hover", DefaultValue: option.Some("Hover72"), DisabledWhen: state.Truth(disabled), Attrs: templ.Attributes{"aria-label": "自定义悬停图标"}}, Action: "hover", IconRender: renderer, VisibilityToggle: input.VisibilityToggle{OnVisibleChange: b.visible}}),
		button.New(button.Props{ID: "password72-select", OnClick: event.Do[button.Click](ref.Focus(input.FocusOptions{Cursor: input.CursorAll}))}, antgo.Text("聚焦并全选密码")),
		input.New(input.Props{ID: "password72-result", Bind: state.Bind(b.result), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "显隐切换结果"}}),
	)}
}
