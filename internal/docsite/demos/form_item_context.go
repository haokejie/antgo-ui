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
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

type ItemContextValues struct {
	Name      string `json:"name"`
	Temporary string `json:"temporary"`
}
type ItemContextBindings struct {
	NoStyleVersion event.Binding[input.Change]
	ControlVersion event.Binding[input.Change]
	Finish         event.Binding[form.Submit[ItemContextValues]]
	Validate       form.ValidatorRef
}

func ItemContextRef() form.Ref[ItemContextValues] {
	return form.NewRef("context-form", option.Some(ItemContextValues{Name: "保留初值", Temporary: "不保留初值"}))
}
func ItemContextProps(bindings ItemContextBindings) form.Props[ItemContextValues] {
	return form.Props[ItemContextValues]{Ref: ItemContextRef(), Layout: "vertical", Size: config.Small, OnFinish: bindings.Finish}
}
func ContextOuterProps() form.ItemProps {
	return form.ItemProps{ID: "context-shell", Label: "区域外 styled 父项", HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusWarning), FeedbackIcons: form.FeedbackIcons{form.StatusWarning: {Content: antgo.Text("父图标")}}}
}
func ContextMiddleProps() form.ItemProps {
	return form.ItemProps{ID: "context-middle", NoStyle: true}
}
func ContextControlProps(bindings ItemContextBindings) form.ItemProps {
	return form.ItemProps{ID: "context-control-item", Name: form.Path("temporary"), Label: "只替换控件", Preserve: option.Some(false), HasFeedback: option.Some(true), Rules: []form.Rule{form.Required("控件不能为空"), {Validator: bindings.Validate}}}
}
func ContextNoStyleBody(version string, bindings ItemContextBindings) templ.Component {
	if version == "none" {
		return antgo.Text("NoStyle 字段已移除")
	}
	return form.Item(form.ItemProps{ID: "context-name-item", Name: form.Path("name"), NoStyle: true, Rules: []form.Rule{form.Required("NoStyle 名称必填"), {Validator: bindings.Validate}}}, input.New(input.Props{ID: "context-name", Placeholder: version, Attrs: templ.Attributes{"data-context-version": version}}))
}
func ContextControlBody(version string) templ.Component {
	if version == "none" {
		return antgo.Text("控件已卸载，外部 Item 保持")
	}
	id := "context-input"
	if version == "new-id" {
		id = "context-other-input"
	}
	component := input.New(input.Props{ID: id, Placeholder: version, Attrs: templ.Attributes{"data-context-version": version}})
	if version == "multiple" {
		return antgo.Group(component, input.New(input.Props{ID: "context-extra-input"}))
	}
	return component
}
func ContextNoStyleFragment(version string, bindings ItemContextBindings) templ.Component {
	outer := ContextOuterProps()
	if version == "mismatch" {
		outer.HideHelp = true
	}
	if version == "foreign" {
		outer.ID = "context-foreign"
		return form.Items(ItemContextProps(bindings), form.ItemContent(outer, antgo.Text("错误归属")))
	}
	inner := form.ItemContent(ContextMiddleProps(), ContextNoStyleBody(version, bindings))
	if version == "missing-middle" {
		inner = ContextNoStyleBody(version, bindings)
	}
	return form.Items(ItemContextProps(bindings), form.ItemContent(outer, inner))
}
func ContextControlFragment(version string, bindings ItemContextBindings) templ.Component {
	props := ContextControlProps(bindings)
	if version == "mismatch" {
		props.Help = option.Some("不能在此修改父项")
	}
	return form.Items(ItemContextProps(bindings), form.ItemContent(props, ContextControlBody(version)))
}
func ItemContextForm(bindings ItemContextBindings) Scenario {
	ref := ItemContextRef()
	foreign := ContextOuterProps()
	foreign.ID = "context-foreign"
	return Scenario{ID: "form-item-context", Title: "跨 Item 边界的局部内容", Description: "外部 styled/NoStyle 父链通过 ItemContent 重建渲染上下文；命名 Item 保持原标签和错误容器，只替换、移除或重挂内部控件。协议和 DOM 归属不一致时整份响应回滚。", Wide: true, Content: config.Provider(config.Props{ID: "context-theme"}, themePanel("context-panel", "父 Item 与局部内容",
		themeButton("context-default", "默认", config.SetTheme("context-theme", theme.Config{})), themeButton("context-dark", "暗色", config.SetTheme("context-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("context-compact", "紧凑", config.SetTheme("context-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
		input.New(input.Props{ID: "context-no-style-request", Placeholder: "NoStyle: next / none / return", OnChange: bindings.NoStyleVersion, Attrs: templ.Attributes{"aria-label": "NoStyle 内容版本"}}),
		input.New(input.Props{ID: "context-control-request", Placeholder: "控件: next / none / return", OnChange: bindings.ControlVersion, Attrs: templ.Attributes{"aria-label": "控件内容版本"}}),
		form.New(ItemContextProps(bindings),
			form.Item(ContextOuterProps(), form.Item(ContextMiddleProps(), antgo.Region("context-no-style", ContextNoStyleBody("initial", bindings)))),
			form.Item(ContextControlProps(bindings), antgo.Region("context-control", ContextControlBody("initial"))),
			form.Item(foreign, antgo.Text("此父项不包含目标 Region")),
			button.New(button.Props{ID: "context-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("提交当前注册字段")),
			button.New(button.Props{ID: "context-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("重置表单"))),
		input.New(input.Props{ID: "context-result", Bind: state.Bind(state.New("context-result", "等待提交")), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "上下文表单结果"}}),
	))}
}
