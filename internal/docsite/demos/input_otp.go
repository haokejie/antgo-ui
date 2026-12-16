package demos

import (
	"context"
	"fmt"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type OTP74Values struct {
	Code string `json:"code"`
}
type InputOTPBindings struct {
	entered   event.Binding[input.OTPInput]
	completed event.Binding[input.OTPChange]
	refresh   event.Binding[button.Click]
}

func InputOTPEndpoints(mux *http.ServeMux, app *antgo.App) (InputOTPBindings, error) {
	var b InputOTPBindings
	entered, err := event.NewEndpoint[input.OTPInput]("/actions/otp74-input", func(_ context.Context, e input.OTPInput) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("otp74-draft-result", "等待逐格输入"), fmt.Sprintf("草稿单元：%d", len(e.Values))))}}, nil
	})
	if err != nil {
		return b, err
	}
	mux.Handle(entered.Path(), app.EventHandler(entered))
	b.entered = entered.Binding()
	completed, err := event.NewEndpoint[input.OTPChange]("/actions/otp74-change", func(_ context.Context, e input.OTPChange) (event.Result, error) {
		var code string
		if err := e.Value.Decode(&code); err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("otp74-complete-result", "等待完整输入"), "完整值："+code))}}, nil
	})
	if err != nil {
		return b, err
	}
	mux.Handle(completed.Path(), app.EventHandler(completed))
	b.completed = completed.Binding()
	refresh, err := event.NewEndpoint[button.Click]("/actions/otp74-refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("otp74-region-demo", InputOTPTarget(true))}}, nil
	}, event.WithRegions("otp74-region-demo"))
	if err != nil {
		return b, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	b.refresh = refresh.Binding()
	return b, nil
}
func InputOTPs(b InputOTPBindings) Scenario {
	disabled := state.New("otp74-disabled", false)
	complete := state.New("otp74-code", "")
	ref := input.NewOTPRef("otp74-basic")
	formRef := form.NewRef[OTP74Values]("otp74-form", option.Some(OTP74Values{Code: "2468"}))
	return Scenario{ID: "input-otp-demo", Title: "OTP 逐格输入与完整值通知", Description: "支持整串粘贴、键盘移动、同步格式化与遮罩。逐格草稿通过 OnInput 通知，填满后才提交绑定值并触发 OnChange。", Wide: true, Content: flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16, Style: semantic.Style{"width": "100%", "max-width": "640px"}},
		checkbox.New(checkbox.Props{ID: "otp74-disabled", Bind: state.Bind(disabled)}, antgo.Text("禁用 OTP 输入")),
		antgo.Text("六格输入：支持粘贴，填满后更新绑定模型"),
		input.OTP(input.OTPProps{Ref: ref, Bind: state.Bind(complete), DisabledWhen: state.Truth(disabled), AutoComplete: option.Some("one-time-code"), OnInput: b.entered, OnChange: b.completed, Attrs: templ.Attributes{"aria-label": "六格验证码"}}),
		flex.New(flex.Props{Gap: 8, Wrap: true}, button.New(button.Props{ID: "otp74-focus", OnClick: event.Do[button.Click](ref.Focus())}, antgo.Text("聚焦首格")), button.New(button.Props{ID: "otp74-blur", OnClick: event.Do[button.Click](ref.Blur())}, antgo.Text("全部失焦"))),
		input.New(input.Props{ID: "otp74-draft-result", ReadOnly: true, Bind: state.Bind(state.New("otp74-draft-result", "等待逐格输入")), Attrs: templ.Attributes{"aria-label": "逐格输入通知"}}),
		input.New(input.Props{ID: "otp74-complete-result", ReadOnly: true, Bind: state.Bind(state.New("otp74-complete-result", "等待完整输入")), Attrs: templ.Attributes{"aria-label": "完整输入通知"}}),
		antgo.Text("同步转大写与自定义分隔符"),
		input.OTP(input.OTPProps{ID: "otp74-format", DefaultValue: option.Some("ab12"), Formatter: expr.Upper(expr.Value()), DisabledWhen: state.Truth(disabled), Separator: func(index int) content.Node {
			if index == 2 {
				return content.Text("—")
			}
			return content.Null()
		}, Attrs: templ.Attributes{"aria-label": "格式化验证码"}}),
		antgo.Text("遮罩保持原值，Form 字段支持本地重置"),
		form.New(form.Props[OTP74Values]{Ref: formRef, Layout: "vertical"}, form.Item(form.ItemProps{Name: form.Path("code"), Label: "一次性密码", HasFeedback: option.Some(true)}, input.OTP(input.OTPProps{ID: "otp74-form-code", Length: option.Some(4.0), Mask: true, DisabledWhen: state.Truth(disabled), InputMode: "numeric", Type: option.Some("tel")})), button.New(button.Props{ID: "otp74-reset", OnClick: event.Do[button.Click](formRef.Reset())}, antgo.Text("重置密码"))),
		antgo.Text("HTTP 更新配置时保留逐格草稿"), antgo.Region("otp74-region-demo", InputOTPTarget(false)), button.New(button.Props{ID: "otp74-refresh", OnClick: b.refresh}, antgo.Text("更新长度与外观配置")),
	)}
}
func InputOTPTarget(updated bool) templ.Component {
	p := input.OTPProps{ID: "otp74-target", DefaultValue: option.Some("abcd"), Formatter: expr.Upper(expr.Value()), Attrs: templ.Attributes{"aria-label": "HTTP 保留 OTP 草稿"}}
	if updated {
		p.Length = option.Some(8.0)
		p.Variant = config.Filled
	}
	return input.OTP(p)
}
