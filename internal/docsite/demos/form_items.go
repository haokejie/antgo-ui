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

type ItemsValues struct {
	Outside   string `json:"outside"`
	Name      string `json:"name"`
	Ephemeral string `json:"ephemeral"`
	Flag      bool   `json:"flag"`
}
type ItemsBindings struct {
	Version  event.Binding[input.Change]
	Finish   event.Binding[form.Submit[ItemsValues]]
	Validate form.ValidatorRef
}

func ItemsRef() form.Ref[ItemsValues] {
	return form.NewRef("items-form", option.Some(ItemsValues{Outside: "外部初值", Name: "字段初值", Ephemeral: "短期初值"}))
}
func ItemsProps(bindings ItemsBindings) form.Props[ItemsValues] {
	return form.Props[ItemsValues]{Ref: ItemsRef(), Name: option.Some("partial"), Layout: "vertical", Size: config.Small, OnFinish: bindings.Finish, FeedbackIcons: form.FeedbackIcons{form.StatusError: {Content: form.FeedbackText(form.FeedbackTextProps{Source: form.FeedbackErrorCount})}}}
}
func ItemsBody(version string, bindings ItemsBindings) templ.Component {
	if version == "none" {
		return antgo.Text("局部字段已移除")
	}
	name := "name"
	if version == "switch" {
		name = "ephemeral"
	}
	message := "名称不能为空"
	if version == "new-rule" {
		message = "更新后的必填规则"
	}
	rules := []form.Rule{form.Required(message)}
	if bindings.Validate.IsSet() {
		rules = append(rules, form.Rule{Validator: bindings.Validate})
	}
	children := []templ.Component{
		itemsVersionTemplate(version),
		form.Item(form.ItemProps{ID: "items-name-item", Name: form.Path(name), Label: "局部名称", Rules: rules, HasFeedback: option.Some(true)}, input.New(input.Props{ID: "items-name", Attrs: templ.Attributes{"data-items-version": version}})),
		form.Item(form.ItemProps{ID: "items-ephemeral-item", Name: form.Path("ephemeral"), Label: "不保留的字段", Preserve: option.Some(false)}, input.New(input.Props{ID: "items-ephemeral"})),
		form.Item(form.ItemProps{ID: "items-group", Label: "局部 NoStyle 组合"}, form.Item(form.ItemProps{ID: "items-flag-item", Name: form.Path("flag"), NoStyle: true}, checkbox.New(checkbox.Props{ID: "items-flag"}, antgo.Text("显式 false")))),
	}
	if version == "switch" {
		children = children[:2]
	}
	if version == "duplicate" {
		children = append(children, form.Item(form.ItemProps{Name: form.Path("outside")}, input.New(input.Props{ID: "items-duplicate"})))
	}
	return antgo.Group(children...)
}
func ItemsForm(bindings ItemsBindings) Scenario {
	ref := ItemsRef()
	return Scenario{ID: "form-items", Title: "局部 Item 片段与生命周期", Description: "只替换 Form 内声明的字段区域。服务端使用相同 Ref 和配置调用 form.Items，保持原 Form 和外部字段；Go 内容重新执行，值、校验、焦点和注销由同一模型协调。", Wide: true, Content: config.Provider(config.Props{ID: "items-theme"}, themePanel("items-panel", "局部字段更新",
		themeButton("items-default", "默认", config.SetTheme("items-theme", theme.Config{})), themeButton("items-dark", "暗色", config.SetTheme("items-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("items-compact", "紧凑", config.SetTheme("items-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
		input.New(input.Props{ID: "items-request", Placeholder: "next / none / switch / new-rule", OnChange: bindings.Version, Attrs: templ.Attributes{"aria-label": "局部字段版本"}}),
		form.New(ItemsProps(bindings),
			form.Item(form.ItemProps{ID: "items-outside-item", Name: form.Path("outside"), Label: "区域外字段", Rules: []form.Rule{{Validator: bindings.Validate}}}, input.New(input.Props{ID: "items-outside"})),
			antgo.Region("items-editor", ItemsBody("initial", bindings)),
			button.New(button.Props{ID: "items-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("提交当前注册字段")),
			button.New(button.Props{ID: "items-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("重置表单"))),
		input.New(input.Props{ID: "items-result", Bind: state.Bind(state.New("items-result", "等待提交")), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "局部表单结果"}}),
	))}
}
