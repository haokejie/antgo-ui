package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

type ArrayRuleValues struct {
	Indexed []string `json:"indexed"`
	Choices []string `json:"choices"`
	Warning []string `json:"warning"`
	Literal []string `json:"literal.key"`
	Confirm string   `json:"confirm,omitempty"`
}

func ArrayRuleForm(validator form.ValidatorRef, finish event.Binding[form.Submit[ArrayRuleValues]], update event.Binding[input.Change]) Scenario {
	return Scenario{ID: "form-array-rules", Title: "数组元素规则与 Checkbox.Group", Description: "父规则通过后按 defaultField 递归验证元素。Go 校验接收完整模型及当前元素路径；每个元素使用独立通道，重检、重置和卸载取消旧结果。", Wide: true, Content: config.Provider(config.Props{ID: "array-rules-theme"}, themePanel("array-rules-panel", "数组校验",
		themeButton("array-rules-default", "默认", config.SetTheme("array-rules-theme", theme.Config{})), themeButton("array-rules-dark", "暗色", config.SetTheme("array-rules-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("array-rules-compact", "紧凑", config.SetTheme("array-rules-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
		input.New(input.Props{ID: "array-rules-update", OnChange: update, Attrs: templ.Attributes{"aria-label": "更新数组表单"}}),
		antgo.Region("array-rules-editor", ArrayRuleBody("initial", validator, finish)),
		input.New(input.Props{ID: "array-rules-reply", ReadOnly: true, Bind: state.Bind(state.New("array-rules-reply", ""))}),
	))}
}

func ArrayRuleBody(mode string, validator form.ValidatorRef, finish event.Binding[form.Submit[ArrayRuleValues]]) templ.Component {
	ref := form.NewRef[ArrayRuleValues]("array-rules-form", option.Value[ArrayRuleValues]{})
	props := form.Props[ArrayRuleValues]{Ref: ref, Layout: "vertical", OnFinish: finish}
	fields := []templ.Component{}
	if mode != "remove" {
		fields = append(fields, form.Item(form.ItemProps{Name: form.Path("choices"), Label: "语言选择", Rules: []form.Rule{
			{Type: "array", Required: option.Some(true), Min: option.Some(2.0), Message: "至少选择两项", DefaultField: &form.Rule{Validator: validator}},
		}}, checkbox.Group(checkbox.GroupProps[string]{ID: "array-choices", Options: []checkbox.GroupOption[string]{{Value: "go-a", Label: antgo.Text("Go A")}, {Value: "bad", Label: antgo.Text("无效语言")}, {Value: "go-b", Label: antgo.Text("Go B")}}})))
	}
	fields = append(fields,
		form.Item(form.ItemProps{Name: form.Path("warning"), Label: "警告选择", Rules: []form.Rule{{Type: "array", WarningOnly: option.Some(true), DefaultField: &form.Rule{Pattern: "^ok", Message: "警告 ${name}"}}}}, checkbox.Group(checkbox.GroupProps[string]{ID: "array-warning", Options: []checkbox.GroupOption[string]{{Value: "ok", Label: antgo.Text("有效")}, {Value: "bad", Label: antgo.Text("仅警告")}}})),
		form.Item(form.ItemProps{Name: form.Path("literal.key"), Label: "字面路径选择", Rules: []form.Rule{{Type: "array", DefaultField: &form.Rule{Pattern: "^ok", Message: "元素 ${name} / ${label}"}}}}, checkbox.Group(checkbox.GroupProps[string]{ID: "array-literal", Options: []checkbox.GroupOption[string]{{Value: "bad", Label: antgo.Text("字面错误")}, {Value: "ok", Label: antgo.Text("字面有效")}}})),
		form.Item(form.ItemProps{Name: form.Path("indexed"), Label: "首项规则", Rules: []form.Rule{{
			Type: "array", Fields: map[string]form.Rule{"0": {Pattern: "^go-", Message: "首项需为 Go 语言"}},
			DefaultField: &form.Rule{Validator: validator},
		}}}, checkbox.Group(checkbox.GroupProps[string]{ID: "array-indexed", Options: []checkbox.GroupOption[string]{
			{Value: "go-a", Label: antgo.Text("Go A")}, {Value: "bad", Label: antgo.Text("其他")},
		}})),
		form.Item(form.ItemProps{Name: form.Path("confirm"), Label: "依赖值"}, input.New(input.Props{ID: "array-confirm"})),
		button.New(button.Props{ID: "array-rules-submit", HTMLType: button.Submit}, antgo.Text("提交数组")),
		button.New(button.Props{ID: "array-rules-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("重置数组")),
		button.New(button.Props{ID: "array-rules-set", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("choices"), []string{"go-b", "go-a"}))}, antgo.Text("外部赋值")),
	)
	return form.New(props, fields...)
}
