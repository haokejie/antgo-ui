package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
)

type ActionValues struct {
	Name    string `json:"name,omitempty"`
	Code    string `json:"code,omitempty"`
	Literal string `json:"literal.key,omitempty"`
}

func ActionsForm(validator form.ValidatorRef, remote event.Binding[button.Click]) Scenario {
	ref := form.NewRef[ActionValues]("actions-form", option.Value[ActionValues]{})
	buttonAction := func(id, text string, actions ...event.Action) templ.Component {
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](actions...)}, antgo.Text(text))
	}
	return Scenario{ID: "form-actions", Title: "字段状态与滚动定位", Description: "按名称更新错误、警告、触碰或校验状态；未提供的消息保留，空数组清空。提交失败定位首个错误，滚动边界限定在表单容器，FocusField 可独立聚焦。", Wide: true, Content: config.Provider(config.Props{ID: "actions-config", Form: &config.FormConfig{ScrollToFirstError: option.Some(true), ScrollOptions: config.ScrollOptions{Focus: true, Boundary: "actions-scroll"}}},
		themePanel("actions-panel", "字段状态",
			themeButton("actions-default", "默认", config.SetTheme("actions-config", theme.Config{})),
			themeButton("actions-dark", "暗色", config.SetTheme("actions-config", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})),
			themeButton("actions-compact", "紧凑", config.SetTheme("actions-config", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
			buttonAction("actions-errors", "设置字段消息", ref.SetFields(form.FieldData{Name: form.Path("name"), Errors: []string{"名称已被使用 <name>"}, Warnings: []string{"请更换名称"}, Touched: option.Some(true)})),
			buttonAction("actions-clear", "清空字段消息", ref.SetFields(form.FieldData{Name: form.Path("name"), Errors: []string{}, Warnings: []string{}, Validating: option.Some(false), Touched: option.Some(false)})),
			buttonAction("actions-value", "更新值并保留消息", ref.SetFields(form.FieldData{Name: form.Path("name"), Value: option.Some[any]("新的名称")})),
			buttonAction("actions-validating", "设置校验中", ref.SetFields(form.FieldData{Name: form.Path("name"), Validating: option.Some(true)})),
			buttonAction("actions-literal", "字面键消息", ref.SetFields(form.FieldData{Name: form.Path("literal.key"), Warnings: []string{"字面键警告"}})),
			buttonAction("actions-scroll-button", "滚动并聚焦末项", ref.ScrollToField(form.Path("code"), form.ScrollOptions{Focus: true, Boundary: "actions-scroll", Block: "center", ScrollMode: "always"})),
			buttonAction("actions-focus", "聚焦名称", ref.FocusField(form.Path("name"))),
			buttonAction("actions-submit", "提交并定位错误", ref.Submit()),
			buttonAction("actions-reset", "重置字段状态", ref.Reset()),
			button.New(button.Props{ID: "actions-remote", OnClick: remote}, antgo.Text("Go 返回字段错误")),
			actionScroll(form.New(form.Props[ActionValues]{Ref: ref, Layout: "vertical", ValidateTriggers: []string{}},
				form.Item(form.ItemProps{Name: form.Path("name"), Label: "动作名称", Rules: []form.Rule{form.Required("请填写动作名称"), {Validator: validator}}}, input.New(input.Props{ID: "actions-name"})),
				form.Item(form.ItemProps{Name: form.Path("literal.key"), Label: "字面键"}, input.New(input.Props{ID: "actions-literal-value"})),
				actionSpacer(),
				form.Item(form.ItemProps{Name: form.Path("code"), Label: "底部代码", Rules: []form.Rule{form.Required("请填写底部代码")}}, input.New(input.Props{ID: "actions-code"})),
			)),
		))}
}
