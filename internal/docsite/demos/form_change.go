package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

type ChangeValues struct {
	Name     string   `json:"name,omitempty"`
	Confirm  string   `json:"confirm,omitempty"`
	Plain    string   `json:"literal.key,omitempty"`
	Blur     string   `json:"blur,omitempty"`
	Flag     bool     `json:"flag"`
	Choices  []string `json:"choices"`
	Frozen   string   `json:"frozen,omitempty"`
	Retained string   `json:"retained,omitempty"`
}

func ChangeForm(values event.Binding[form.ValuesChange], fields event.Binding[form.FieldsChange], check form.ValidatorRef, inputChange event.Binding[input.Change]) Scenario {
	ref := form.NewRef("change-form", option.Some(ChangeValues{Name: "seed", Flag: false, Choices: []string{"a"}, Frozen: "固定值", Retained: "未注册保留值"}))
	return Scenario{ID: "form-change-events", Title: "值变化与字段状态事件", Description: "OnValuesChange 接收规范化后的变化值和注册值；OnFieldsChange 分别报告值变化、校验开始和结束。显式赋值、SetFields 和重置不产生变化回调，完整值保留 undefined、null 与数组空位。", Wide: true, Content: config.Provider(config.Props{ID: "change-theme"}, themePanel("change-panel", "变化事件",
		themeButton("change-default", "默认", config.SetTheme("change-theme", theme.Config{})), themeButton("change-dark", "暗色", config.SetTheme("change-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("change-compact", "紧凑", config.SetTheme("change-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
		form.New(form.Props[ChangeValues]{Ref: ref, Layout: "vertical", Class: "demo-change-form", OnValuesChange: values, OnFieldsChange: fields},
			form.Item(form.ItemProps{Name: form.Path("name"), Label: "名称（trim 与异步规则）", Normalize: expr.Trim(expr.Value()), HasFeedback: option.Some(true), Rules: []form.Rule{{Min: option.Some(3.0), Message: "至少三个字符"}, {Min: option.Some(6.0), WarningOnly: option.Some(true), Message: "建议至少六个字符"}, {Validator: check}}}, input.New(input.Props{ID: "change-name", OnChange: inputChange})),
			form.Item(form.ItemProps{Name: form.Path("confirm"), Label: "确认名称（编辑后参与依赖校验）", Dependencies: []form.NamePath{form.Path("name")}, Rules: []form.Rule{{EqualTo: form.Path("name"), Message: "名称不一致"}}}, input.New(input.Props{ID: "change-confirm"})),
			form.Item(form.ItemProps{Label: "NoStyle 普通字段"}, form.Item(form.ItemProps{Name: form.Path("literal.key"), NoStyle: true}, input.New(input.Props{ID: "change-plain"}))),
			form.Item(form.ItemProps{Name: form.Path("blur"), Label: "失焦校验", ValidateTriggers: []string{"blur"}, Rules: []form.Rule{form.Required("失焦字段必填")}}, input.New(input.Props{ID: "change-blur"})),
			form.Item(form.ItemProps{Name: form.Path("flag"), Label: "布尔字段"}, checkbox.New(checkbox.Props{ID: "change-flag"}, antgo.Text("显式 false / true"))),
			form.Item(form.ItemProps{Name: form.Path("choices"), Label: "数组字段"}, checkbox.Group(checkbox.GroupProps[string]{ID: "change-choices", Options: []checkbox.GroupOption[string]{{Value: "a", Label: antgo.Text("选项 A")}, {Value: "b", Label: antgo.Text("选项 B")}}})),
			form.Item(form.ItemProps{Name: form.Path("frozen"), Label: "normalize 返回原值", Normalize: expr.Previous()}, input.New(input.Props{ID: "change-frozen"})),
			button.New(button.Props{ID: "change-set", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("name"), "外部名称"), ref.SetFields(form.FieldData{Name: form.Path("blur"), Errors: []string{"手工消息"}, Touched: option.Some(true)}))}, antgo.Text("静默赋值与消息")),
			button.New(button.Props{ID: "change-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("重置")),
			button.New(button.Props{ID: "change-validate", OnClick: event.Do[button.Click](ref.ValidateFields(form.ValidateOptions{Names: []form.NamePath{form.Path("name")}}))}, antgo.Text("显式校验")),
			button.New(button.Props{ID: "change-silent", OnClick: event.Do[button.Click](ref.ValidateFields(form.ValidateOptions{Names: []form.NamePath{form.Path("name")}, ValidateOnly: true}))}, antgo.Text("仅返回校验结果")),
		),
		checkbox.New(checkbox.Props{ID: "change-values-seen", Bind: state.Bind(state.New("change-values-seen", false)), Disabled: option.Some(true)}, antgo.Text("Go 已接收值变化")),
		checkbox.New(checkbox.Props{ID: "change-fields-seen", Bind: state.Bind(state.New("change-fields-seen", false)), Disabled: option.Some(true)}, antgo.Text("Go 已接收字段状态")),
		queryLine("名称 touched", form.Watch(form.WatchProps[bool]{ID: "change-touched", Query: ref.IsFieldTouched(form.Path("name"))})),
		queryLine("校验中", form.Watch(form.WatchProps[bool]{ID: "change-validating", Query: ref.IsFieldsValidating(nil)})),
		queryLine("实时消息", form.Watch(form.WatchProps[[]form.FieldErrors]{ID: "change-errors", Query: ref.GetFieldsError(nil), Format: "json"})),
	))}
}
