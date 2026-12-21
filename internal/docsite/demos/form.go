package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

type Profile struct {
	Name     string  `json:"name,omitempty"`
	Email    string  `json:"email,omitempty"`
	Password string  `json:"password,omitempty"`
	Confirm  string  `json:"confirm,omitempty"`
	Agree    bool    `json:"agree"`
	Nickname *string `json:"nickname"`
}

const FormReply = "form-reply"

func Forms(finish event.Binding[form.Submit[Profile]], failed event.Binding[form.Failed[Profile]], region event.Binding[input.Change], validator form.ValidatorRef, asyncRegion event.Binding[input.Change], preserveRegion event.Binding[input.Change]) []Scenario {
	ref := form.NewRef[Profile]("profile-form", option.Value[Profile]{})
	reply := state.New(FormReply, "尚未提交")
	return []Scenario{
		{ID: "form-profile", Title: "类型化表单与本地规则", Description: "姓名同步去空白；邮箱在失焦时校验，确认密码依赖密码。只有通过校验才请求显式 Go 端点。", Wide: true, Content: antgo.Group(
			config.Provider(config.Props{ID: "profile-config"}, themePanel("profile-panel", "资料表单", form.New(form.Props[Profile]{Ref: ref, Class: "docs-form", Layout: "vertical", OnFinish: finish, OnFinishFailed: failed},
				form.Item(form.ItemProps{Name: form.Path("name"), Label: "姓名", Normalize: expr.Trim(expr.Value()), Rules: []form.Rule{form.Required("请输入姓名"), {Min: option.Some(3.0), WarningOnly: option.Some(true), Message: "建议使用至少三个字符"}}}, input.New(input.Props{ID: "profile-name", AllowClear: true, Placeholder: "输入姓名"})),
				form.Item(form.ItemProps{Name: form.Path("email"), Label: "邮箱", ValidateTriggers: []string{"blur"}, Rules: []form.Rule{form.Required("请输入邮箱"), {Type: "email", Message: "请输入有效邮箱"}}}, input.New(input.Props{ID: "profile-email"})),
				form.Item(form.ItemProps{Name: form.Path("password"), Label: "密码", Rules: []form.Rule{form.Required("请输入密码"), {Min: option.Some(6.0), Message: "密码至少六位"}}}, input.New(input.Props{ID: "profile-password", Type: "password"})),
				form.Item(form.ItemProps{Name: form.Path("confirm"), Label: "确认密码", Dependencies: []form.NamePath{form.Path("password")}, Rules: []form.Rule{form.Required("请确认密码"), {EqualTo: form.Path("password"), Message: "两次密码不一致"}}}, input.New(input.Props{ID: "profile-confirm", Type: "password"})),
				form.Item(form.ItemProps{Name: form.Path("agree"), Rules: []form.Rule{{Type: "enum", Required: option.Some(true), Enum: []any{true}, Message: "请同意使用条款"}}}, checkbox.New(checkbox.Props{ID: "profile-agree"}, antgo.Text("同意使用条款"))),
				form.Item(form.ItemProps{}, button.New(button.Props{ID: "profile-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("提交资料")), button.New(button.Props{ID: "profile-reset", HTMLType: button.Reset}, antgo.Text("重置"))),
			))),
			input.New(input.Props{ID: "profile-mirror", Bind: state.Field[string](ref.Values(), form.Path("name")), ReadOnly: true, Placeholder: "同一模型的姓名"}),
			input.New(input.Props{ID: "profile-result", Bind: state.Bind(reply), ReadOnly: true}),
			button.New(button.Props{ID: "profile-set", OnClick: event.Do[button.Click](form.SetFieldValue(ref, form.Path("name"), "Go 声明的姓名"), ref.SetFieldsValue(Profile{Email: "go@example.com"}))}, antgo.Text("设置字段")),
			button.New(button.Props{ID: "profile-reset-ref", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("Ref 重置")),
			button.New(button.Props{ID: "profile-submit-ref", OnClick: event.Do[button.Click](ref.Submit())}, antgo.Text("Ref 提交")),
			button.New(button.Props{ID: "profile-dark", OnClick: event.Do[button.Click](config.SetTheme("profile-config", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}}))}, antgo.Text("暗色主题")),
		)},
		{ID: "form-initial", Title: "初值、null 与语言", Description: "显式空字符串、false 和 null 保持原值；缺失值显示为空而不提前写入。英文局部配置不影响其他表单。", Wide: true, Content: config.Provider(config.Props{ID: "form-english", Locale: locale.EnUS()},
			form.New(form.Props[Profile]{ID: "initial-form", Class: "docs-form", InitialValues: option.Some(Profile{Name: "初始姓名", Agree: false}), Layout: "vertical", OnFinish: finish},
				form.Item(form.ItemProps{Name: form.Path("name"), Label: "Name", Rules: []form.Rule{{Required: option.Some(true)}}}, input.New(input.Props{ID: "initial-name"})),
				form.Item(form.ItemProps{Name: form.Path("nickname"), Label: "Nickname"}, input.New(input.Props{ID: "initial-nickname"})),
				form.Item(form.ItemProps{Name: form.Path("agree"), Label: "Remember"}, checkbox.New(checkbox.Props{ID: "initial-agree"}, antgo.Text("Remember me"))),
				button.New(button.Props{ID: "initial-reset", HTMLType: button.Reset}, antgo.Text("Reset")), button.New(button.Props{ID: "initial-submit", HTMLType: button.Submit}, antgo.Text("Submit")),
			))},
		{ID: "form-region", Title: "整个表单的区域更新", Description: "稳定身份保留共享值、错误与触碰状态；主题、字段与模型沿用区域事务。", Wide: true, Content: antgo.Group(
			input.New(input.Props{ID: "form-region-version", Placeholder: "输入版本触发区域更新", OnChange: region}),
			antgo.Region("form-editor", FormRegionBody("initial")),
		)},
		pathForm(),
		asyncForm(finish, failed, validator, asyncRegion),
		lifecycleForm(),
		noStyleForm(),
		helpForm(),
		preserveForm(preserveRegion),
	}
}
func FormRegionBody(version string) templ.Component {
	return form.New(form.Props[Profile]{ID: "region-form", Class: "docs-form", Layout: "vertical", Attrs: templ.Attributes{"data-form-generation": version}},
		antgo.Text("版本："+version),
		form.Item(form.ItemProps{Name: form.Path("name"), Label: "区域姓名", Rules: []form.Rule{form.Required("区域姓名必填")}}, input.New(input.Props{ID: "region-form-name"})),
		button.New(button.Props{ID: "region-form-submit", HTMLType: button.Submit}, antgo.Text("校验区域表单")),
	)
}

func pathForm() Scenario {
	return Scenario{ID: "form-paths", Title: "名称路径", Description: "名称中的点号和原型同名键按字面属性处理，不拆分或跳过字段校验。", Wide: true, Content: form.New(form.Props[map[string]string]{ID: "path-form", Class: "docs-form", Layout: "vertical", OnFinish: event.Do[form.Submit[map[string]string]](message.Success("路径字段校验通过"))},
		form.Item(form.ItemProps{Name: form.Path("a.b"), Label: "字面点号键", Rules: []form.Rule{form.Required("点号字段必填")}}, input.New(input.Props{ID: "path-dot-name"})),
		form.Item(form.ItemProps{Name: form.Path("__proto__"), Label: "原型同名键", Rules: []form.Rule{form.Required("原型同名字段必填")}}, input.New(input.Props{ID: "path-prototype-name"})),
		button.New(button.Props{ID: "path-submit", HTMLType: button.Submit}, antgo.Text("校验路径字段")),
	)}
}

func asyncForm(finish event.Binding[form.Submit[Profile]], failed event.Binding[form.Failed[Profile]], validator form.ValidatorRef, update event.Binding[input.Change]) Scenario {
	return Scenario{ID: "form-async", Title: "Go 异步校验", Description: "名称 taken 已被占用；名称与邮箱前缀不能相同。旧等待会随字段修改、重置和区域销毁取消，提交等待校验结果。", Wide: true, Content: antgo.Group(
		input.New(input.Props{ID: "async-region-version", Placeholder: "输入版本替换异步表单区域", OnChange: update}),
		antgo.Region("async-form-editor", AsyncFormRegionBody("initial", finish, failed, validator)),
	)}
}
func AsyncFormRegionBody(version string, finish event.Binding[form.Submit[Profile]], failed event.Binding[form.Failed[Profile]], validator form.ValidatorRef) templ.Component {
	ref := form.NewRef[Profile]("async-form", option.Value[Profile]{})
	return form.New(form.Props[Profile]{Ref: ref, Class: "docs-form", Layout: "vertical", OnFinish: finish, OnFinishFailed: failed},
		antgo.Text("异步表单版本："+version),
		form.Item(form.ItemProps{Name: form.Path("name"), Label: "名称", Dependencies: []form.NamePath{form.Path("email")}, ValidateFirst: true, Rules: []form.Rule{form.Required("请输入名称"), {Validator: validator}}}, input.New(input.Props{ID: "async-name", AllowClear: true})),
		form.Item(form.ItemProps{Name: form.Path("email"), Label: "邮箱", Rules: []form.Rule{{Type: "email", Message: "请输入有效邮箱"}}}, input.New(input.Props{ID: "async-email"})),
		form.Item(form.ItemProps{Name: form.Path("nickname"), Label: "备注（不参与名称校验）"}, input.New(input.Props{ID: "async-nickname"})),
		form.Item(form.ItemProps{}, button.New(button.Props{ID: "async-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("校验并提交")), button.New(button.Props{ID: "async-reset", HTMLType: button.Reset}, antgo.Text("重置"))),
		button.New(button.Props{ID: "async-reset-ref", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("Ref 重置异步表单")),
	)
}
func lifecycleForm() Scenario {
	return Scenario{ID: "form-lifecycle", Title: "嵌套字段与重置生命周期", Description: "命名字段和其子内容使用同一重置边界；嵌套边界只重新挂载一次。", Wide: true, Content: form.New(form.Props[Profile]{ID: "lifecycle-form", Class: "docs-form", Layout: "vertical"},
		form.Item(form.ItemProps{Name: form.Path("name"), Label: "外层名称", Rules: []form.Rule{form.Required("外层名称必填")}},
			input.New(input.Props{ID: "lifecycle-name"}),
			form.Item(form.ItemProps{Name: form.Path("email"), Label: "内层邮箱", Rules: []form.Rule{form.Required("内层邮箱必填")}}, input.New(input.Props{ID: "lifecycle-email"})),
			button.New(button.Props{ID: "lifecycle-field-action", OnClick: event.Do[button.Click](message.Success("字段按钮事件"))}, antgo.Text("字段内按钮")),
		),
		button.New(button.Props{ID: "lifecycle-reset", HTMLType: button.Reset}, antgo.Text("重置嵌套字段")),
		button.New(button.Props{ID: "lifecycle-submit", HTMLType: button.Submit}, antgo.Text("校验嵌套字段")),
	)}
}

func noStyleForm() Scenario {
	return Scenario{ID: "form-no-style", Title: "NoStyle 与组合字段", Description: "两个字段直接参与布局，错误汇总在最近的有样式 Item；独立 NoStyle 字段不额外显示错误布局。隐藏字段仍参与收集和校验。", Wide: true, Content: form.New(form.Props[Profile]{ID: "no-style-form", Class: "docs-form", Layout: "vertical"},
		form.Item(form.ItemProps{ID: "contact-item", Label: "联系人", Class: "docs-inline-fields", Required: option.Some(true)},
			form.Item(form.ItemProps{Name: form.Path("name"), NoStyle: true, Normalize: expr.Trim(expr.Value()), Rules: []form.Rule{form.Required("请输入姓名")}}, input.New(input.Props{ID: "no-style-name", Placeholder: "姓名"}), button.New(button.Props{ID: "no-style-child-action", OnClick: event.Do[button.Click](message.Success("组合字段按钮"))}, antgo.Text("字段按钮"))),
			form.Item(form.ItemProps{NoStyle: true}, form.Item(form.ItemProps{Name: form.Path("email"), NoStyle: true, Rules: []form.Rule{form.Required("请输入邮箱"), {Type: "email", Message: "邮箱格式不正确"}}}, input.New(input.Props{ID: "no-style-email", Placeholder: "邮箱"}))),
		),
		form.Item(form.ItemProps{Name: form.Path("nickname"), NoStyle: true, Rules: []form.Rule{{Min: option.Some(4.0), Message: "备注至少四个字符"}}}, input.New(input.Props{ID: "no-style-standalone", Placeholder: "独立字段，不输出错误布局"})),
		form.Item(form.ItemProps{Name: form.Path("agree"), NoStyle: true, Hidden: true}, checkbox.New(checkbox.Props{ID: "no-style-hidden"}, antgo.Text("隐藏字段"))),
		form.Item(form.ItemProps{}, button.New(button.Props{ID: "no-style-submit", HTMLType: button.Submit}, antgo.Text("校验组合字段")), button.New(button.Props{ID: "no-style-reset", HTMLType: button.Reset}, antgo.Text("重置组合字段"))),
	)}
}

func helpForm() Scenario {
	return Scenario{ID: "form-help", Title: "说明文本与错误显示", Description: "Help 显式覆盖自动校验消息，空说明关闭该区域，Extra 独立展示。HideHelp 保留校验并关闭显示；用于 NoStyle 时不向父项汇报错误。", Wide: true, Content: form.New(form.Props[Profile]{ID: "help-form", Class: "docs-form", Layout: "vertical"},
		form.Item(form.ItemProps{ID: "fixed-help", Name: form.Path("name"), Label: "姓名", Help: option.Some("固定说明"), Extra: "额外文本", Rules: []form.Rule{form.Required("姓名必填")}}, input.New(input.Props{ID: "help-name"})),
		form.Item(form.ItemProps{ID: "empty-help", Name: form.Path("email"), Label: "邮箱", Help: option.Some(""), Rules: []form.Rule{form.Required("邮箱必填")}}, input.New(input.Props{ID: "help-empty"})),
		form.Item(form.ItemProps{ID: "muted-parent", Label: "不向父项汇报"}, form.Item(form.ItemProps{Name: form.Path("nickname"), NoStyle: true, HideHelp: true, Rules: []form.Rule{form.Required("备注必填")}}, input.New(input.Props{ID: "help-muted"}))),
		form.Item(form.ItemProps{ID: "hidden-help", Name: form.Path("agree"), HideHelp: true, Rules: []form.Rule{{Type: "enum", Required: option.Some(true), Enum: []any{true}, Message: "请勾选"}}}, checkbox.New(checkbox.Props{ID: "help-hidden"}, antgo.Text("不显示错误布局"))),
		button.New(button.Props{ID: "help-submit", HTMLType: button.Submit}, antgo.Text("校验说明行为")),
	)}
}
