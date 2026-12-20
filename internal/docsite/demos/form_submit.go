package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
)

type SubmitValues struct {
	Name     string `json:"name,omitempty"`
	Code     string `json:"code,omitempty"`
	Tip      string `json:"tip,omitempty"`
	Note     string `json:"note,omitempty"`
	Retained string `json:"retained,omitempty"`
}

func SubmissionForm(check form.ValidatorRef, finish event.Binding[form.Submit[SubmitValues]], failed event.Binding[form.Failed[SubmitValues]]) Scenario {
	ref := form.NewRef("submit-form", option.Some(SubmitValues{Name: "short", Code: "taken", Tip: "x", Note: "保留备注", Retained: "未注册值"}))
	return Scenario{ID: "form-submit-results", Title: "提交失败与过期结果", Description: "失败回调包含首条错误、每个失败字段的错误和警告，以及提交时的注册值投影。纯警告不阻止成功；后发检查使旧提交过期，重置与卸载清理旧尝试。", Wide: true, Content: config.Provider(config.Props{ID: "submit-theme"}, themePanel("submit-panel", "提交结果",
		themeButton("submit-default", "默认", config.SetTheme("submit-theme", theme.Config{})), themeButton("submit-dark", "暗色", config.SetTheme("submit-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("submit-compact", "紧凑", config.SetTheme("submit-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
		form.New(form.Props[SubmitValues]{Ref: ref, Layout: "vertical", Class: "demo-submit-form", ValidateTriggers: []string{}, OnFinish: finish, OnFinishFailed: failed, ScrollToFirstError: option.Some(true), ScrollOptions: form.ScrollOptions{Focus: true}},
			form.Item(form.ItemProps{Name: form.Path("name"), Label: "名称（错误与警告并存）", HasFeedback: option.Some(true), Rules: []form.Rule{{Min: option.Some(8.0), Message: "名称至少8个字符"}, {Min: option.Some(12.0), WarningOnly: option.Some(true), Message: "建议至少12个字符"}}}, input.New(input.Props{ID: "submit-name"})),
			form.Item(form.ItemProps{Name: form.Path("code"), Label: "Go 异步代码校验", HasFeedback: option.Some(true), Rules: []form.Rule{{Validator: check}}}, input.New(input.Props{ID: "submit-code"})),
			form.Item(form.ItemProps{Name: form.Path("tip"), Label: "仅警告", Rules: []form.Rule{{Min: option.Some(3.0), WarningOnly: option.Some(true), Message: "提示建议三个字符"}}}, input.New(input.Props{ID: "submit-tip"})),
			form.Item(form.ItemProps{Name: form.Path("note"), Label: "无规则备注"}, input.New(input.Props{ID: "submit-note"})),
			button.New(button.Props{ID: "submit-native", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("原生提交")),
			button.New(button.Props{ID: "submit-ref", OnClick: event.Do[button.Click](ref.Submit())}, antgo.Text("Ref 提交")),
			button.New(button.Props{ID: "submit-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("重置")),
			button.New(button.Props{ID: "submit-check", OnClick: event.Do[button.Click](ref.ValidateFields(form.ValidateOptions{Names: []form.NamePath{form.Path("code")}}))}, antgo.Text("单独检查代码")),
			button.New(button.Props{ID: "submit-mark", OnClick: event.Do[button.Click](ref.SetFields(form.FieldData{Name: form.Path("name"), Errors: []string{"后来设置的名称错误"}, Warnings: []string{"后来设置的警告"}}, form.FieldData{Name: form.Path("note"), Errors: []string{"无规则手工消息"}}))}, antgo.Text("设置手工消息")),
		),
		antgo.Region("submit-reply", antgo.Text("尚未提交")),
	))}
}
