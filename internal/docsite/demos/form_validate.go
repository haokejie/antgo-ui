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
	"github.com/haokejie/antgo-ui/value"
)

type ExplicitValues struct {
	Name    string `json:"name,omitempty"`
	Profile struct {
		City string `json:"city,omitempty"`
	} `json:"profile,omitempty"`
	Pristine string `json:"pristine,omitempty"`
	Warning  string `json:"warning,omitempty"`
	Default  string `json:"default,omitempty"`
	Note     string `json:"note,omitempty"`
	Retained string `json:"retained,omitempty"`
}

func ExplicitValidation(check form.ValidatorRef, success event.Binding[value.Value], failure event.Binding[form.ValidateFailed], update event.Binding[button.Click]) Scenario {
	return Scenario{ID: "form-validate", Title: "按字段校验与静默检查", Description: "ValidateFields 按名称、后代或 dirty 字段选择规则，ValidateOnly 返回结果而不修改界面。显式校验使用独立结果回调，不触发表单提交；外部整值和单字段赋值保留各自的 touched 与校验状态语义。", Wide: true, Content: config.Provider(config.Props{ID: "validate-theme"}, themePanel("validate-panel", "显式校验",
		themeButton("validate-default", "默认", config.SetTheme("validate-theme", theme.Config{})), themeButton("validate-dark", "暗色", config.SetTheme("validate-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("validate-compact", "紧凑", config.SetTheme("validate-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
		button.New(button.Props{ID: "validate-region", OnClick: update}, antgo.Text("重渲染校验表单")), antgo.Region("validate-editor", ExplicitBody(check, success, failure)), input.New(input.Props{ID: "validate-reply", ReadOnly: true, Bind: state.Bind(state.New("validate-reply", "")), Placeholder: "显式校验的 Go 结果"}),
	))}
}
func ExplicitBody(check form.ValidatorRef, success event.Binding[value.Value], failure event.Binding[form.ValidateFailed]) templ.Component {
	ref := form.NewRef("validate-form", option.Some(ExplicitValues{Name: "seed", Retained: "kept"}))
	submitted := state.New("validate-submitted", false)
	action := func(id, text string, options form.ValidateOptions) templ.Component {
		options.OnSuccess = success
		options.OnFailure = failure
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](ref.ValidateFields(options))}, antgo.Text(text))
	}
	local := func(id, text string, actions ...event.Action) templ.Component {
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](actions...)}, antgo.Text(text))
	}
	return antgo.Group(
		form.New(form.Props[ExplicitValues]{Ref: ref, Layout: "vertical", Class: "demo-validate-form", ValidateTriggers: []string{}, OnFinish: event.Do[form.Submit[ExplicitValues]](state.Set(submitted, true))},
			form.Item(form.ItemProps{Name: form.Path("name"), Label: "名称（初值 + Go 校验）", HasFeedback: option.Some(true), Rules: []form.Rule{form.Required("名称必填"), {Validator: check}}}, input.New(input.Props{ID: "validate-name"})),
			form.Item(form.ItemProps{Name: form.Path("profile", "city"), Label: "城市（后代字段）", HasFeedback: option.Some(true), Rules: []form.Rule{form.Required("城市必填")}}, input.New(input.Props{ID: "validate-city"})),
			form.Item(form.ItemProps{Name: form.Path("pristine"), Label: "未触碰的必填字段", Rules: []form.Rule{form.Required("未触碰字段必填")}}, input.New(input.Props{ID: "validate-pristine"})),
			form.Item(form.ItemProps{Name: form.Path("warning"), Label: "警告规则", Rules: []form.Rule{{Min: option.Some(3.0), WarningOnly: option.Some(true), Message: "建议三个字符"}}}, input.New(input.Props{ID: "validate-warning"})),
			form.Item(form.ItemProps{Name: form.Path("default"), Label: "Item 初值（dirty 包含）", InitialValue: option.Some[any]("default"), Rules: []form.Rule{form.Required("默认字段必填")}}, input.New(input.Props{ID: "validate-item-default"})),
			form.Item(form.ItemProps{Name: form.Path("note"), Label: "无规则字段"}, input.New(input.Props{ID: "validate-note"})),
			action("validate-name-only", "仅校验名称", form.ValidateOptions{Names: []form.NamePath{form.Path("name")}}),
			action("validate-all", "校验全部", form.ValidateOptions{}), action("validate-silent", "静默校验全部", form.ValidateOptions{ValidateOnly: true}), action("validate-dirty", "只检查 dirty 字段", form.ValidateOptions{Dirty: true}),
			action("validate-parent", "仅选择父路径", form.ValidateOptions{Names: []form.NamePath{form.Path("profile")}}), action("validate-recursive", "递归检查城市", form.ValidateOptions{Names: []form.NamePath{form.Path("profile")}, Recursive: true}), action("validate-empty", "校验空名称集", form.ValidateOptions{Names: []form.NamePath{}}),
			action("validate-warning-only", "仅检查警告", form.ValidateOptions{Names: []form.NamePath{form.Path("warning")}}),
			local("validate-mark", "设置错误且不标记校验完成", ref.SetFields(form.FieldData{Name: form.Path("name"), Errors: []string{"手工名称错误"}, Warnings: []string{"手工警告"}, Touched: option.Some(false)})),
			local("validate-set-same", "单字段赋相同值", form.SetFieldValue(ref, form.Path("name"), "seed")), local("validate-merge", "外部整值合并", ref.SetFieldsValue(ExplicitValues{Name: "external"})), local("validate-reset", "重置本表单", ref.Reset()),
			local("validate-submit", "触发表单提交", ref.Submit()),
		),
		checkbox.New(checkbox.Props{ID: "validate-submitted", Bind: state.Bind(submitted), Disabled: option.Some(true)}, antgo.Text("提交回调已经执行")),
		queryLine("实时消息", form.Watch(form.WatchProps[[]form.FieldErrors]{ID: "validate-errors", Query: ref.GetFieldsError(nil), Format: "json"})), queryLine("名称 touched", form.Watch(form.WatchProps[bool]{ID: "validate-touched", Query: ref.IsFieldTouched(form.Path("name"))})), queryLine("正在校验", form.Watch(form.WatchProps[bool]{ID: "validate-validating", Query: ref.IsFieldsValidating(nil)})),
	)
}
