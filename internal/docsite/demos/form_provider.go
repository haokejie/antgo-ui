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

type ProviderValues struct {
	Name string   `json:"name,omitempty"`
	Flag bool     `json:"flag"`
	Rows []string `json:"rows,omitempty"`
}
type ProviderBindings struct {
	OuterChange event.Binding[form.ProviderChange]
	InnerChange event.Binding[form.ProviderChange]
	OuterFinish event.Binding[form.ProviderFinish]
	InnerFinish event.Binding[form.ProviderFinish]
	OwnChange   event.Binding[form.FieldsChange]
	OwnFinish   event.Binding[form.Submit[ProviderValues]]
	Version     event.Binding[input.Change]
}

func ProviderForm(bindings ProviderBindings) Scenario {
	target := form.NewRef("provider-target", option.Some(ProviderValues{Name: "目标初值"}))
	return Scenario{ID: "form-provider", Title: "跨表单 Provider 与活实例", Description: "内层、外层 Provider 依次接收字段变化和成功提交，再调用 Form 自身回调。实例映射按名称注册；源表单提交通过实例查询与赋值联动目标表单，名称和字段状态仍由浏览器实时读取。", Wide: true, Content: config.Provider(config.Props{ID: "provider-theme"}, themePanel("provider-panel", "跨表单联动",
		themeButton("provider-default", "默认", config.SetTheme("provider-theme", theme.Config{})), themeButton("provider-dark", "暗色", config.SetTheme("provider-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("provider-compact", "紧凑", config.SetTheme("provider-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
		form.Provider(form.ProviderProps{ID: "provider-outer", OnFormChange: bindings.OuterChange, OnFormFinish: bindings.OuterFinish},
			form.New(form.Props[ProviderValues]{Ref: target, Name: option.Some("target"), Layout: "vertical", Class: "demo-provider-form"}, form.Item(form.ItemProps{Name: form.Path("name"), Label: "目标表单名称"}, input.New(input.Props{ID: "provider-target-name"})), button.New(button.Props{ID: "provider-target-reset", OnClick: event.Do[button.Click](target.Reset())}, antgo.Text("重置目标"))),
			input.New(input.Props{ID: "provider-version", Placeholder: "initial / rename / duplicate / empty / none", OnChange: bindings.Version, Attrs: templ.Attributes{"aria-label": "子表单版本"}}),
			antgo.Region("provider-editor", ProviderBody("initial", bindings)),
			checkbox.New(checkbox.Props{ID: "provider-captured", Bind: state.Bind(state.New("provider-captured", false)), Disabled: option.Some(true)}, antgo.Text("联动开始时目标 touched 的实时查询")),
			checkbox.New(checkbox.Props{ID: "provider-finished", Bind: state.Bind(state.New("provider-finished", false)), Disabled: option.Some(true)}, antgo.Text("Go 已接收 Provider 成功提交")),
			antgo.Region("provider-query-result", antgo.Text("提交后，通过目标实例显式查询当前名称")),
		),
	))}
}
func ProviderBody(version string, bindings ProviderBindings) templ.Component {
	if version == "none" {
		return antgo.Text("子 Provider 已卸载")
	}
	name := "source"
	if version == "rename" {
		name = "renamed"
	}
	source := form.NewRef("provider-source", option.Some(ProviderValues{Name: "源初值", Rows: []string{"未注册首项", "第二项"}}))
	anonymous := form.NewRef("provider-anonymous", option.Some(ProviderValues{Name: "匿名初值"}))
	anonName := option.Value[string]{}
	if version == "empty" {
		anonName = option.Some("")
	}
	children := []templ.Component{
		form.New(form.Props[ProviderValues]{Ref: source, Name: option.Some(name), Layout: "vertical", Class: "demo-provider-form", OnFieldsChange: bindings.OwnChange, OnFinish: bindings.OwnFinish},
			form.Item(form.ItemProps{Name: form.Path("name"), Label: "源表单名称", Rules: []form.Rule{form.Required("源名称必填")}, HasFeedback: option.Some(true)}, input.New(input.Props{ID: "provider-source-name"})),
			form.Item(form.ItemProps{Name: form.Path("flag"), Label: "源布尔值"}, checkbox.New(checkbox.Props{ID: "provider-source-flag"}, antgo.Text("显式 false"))),
			form.Item(form.ItemProps{Name: form.Path("rows", 1), Label: "数组只注册第二项"}, input.New(input.Props{ID: "provider-source-row"})),
			button.New(button.Props{ID: "provider-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("提交并联动目标")),
			button.New(button.Props{ID: "provider-source-reset", OnClick: event.Do[button.Click](source.Reset())}, antgo.Text("重置源表单"))),
		form.New(form.Props[ProviderValues]{Ref: anonymous, Name: anonName, Layout: "vertical", Class: "demo-provider-form"}, form.Item(form.ItemProps{Name: form.Path("name"), Label: "未命名表单（触发事件，不进入映射）"}, input.New(input.Props{ID: "provider-anonymous-name"}))),
	}
	if version == "duplicate" {
		children = append(children, form.New(form.Props[ProviderValues]{ID: "provider-second", Name: option.Some("source"), Layout: "vertical", Class: "demo-provider-form"}, form.Item(form.ItemProps{Name: form.Path("name"), Label: "同名后注册表单"}, input.New(input.Props{ID: "provider-second-name"}))))
	}
	return form.Provider(form.ProviderProps{ID: "provider-inner", OnFormChange: bindings.InnerChange, OnFormFinish: bindings.InnerFinish}, children...)
}
