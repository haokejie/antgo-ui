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

type FeedbackValues struct {
	Name     string `json:"name"`
	Warning  string `json:"warning"`
	Custom   string `json:"custom"`
	Silent   string `json:"silent"`
	Override string `json:"override"`
	Nested   string `json:"nested"`
	Disabled string `json:"disabled"`
}

func FeedbackForm(validator form.ValidatorRef, update event.Binding[input.Change]) Scenario {
	return Scenario{ID: "form-feedback", Title: "字段反馈图标与显式状态", Description: "默认图标随异步校验、错误、警告和成功切换。Form 默认图标与 Item 覆盖共存，NoStyle 按上游继承父图标；图标内容可读取实时错误文本，保持纯装饰和稳定输入焦点。", Wide: true, Content: config.Provider(config.Props{ID: "feedback-theme"}, themePanel("feedback-panel", "反馈状态",
		themeButton("feedback-default", "默认", config.SetTheme("feedback-theme", theme.Config{})), themeButton("feedback-dark", "暗色", config.SetTheme("feedback-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("feedback-compact", "紧凑", config.SetTheme("feedback-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
		input.New(input.Props{ID: "feedback-update", Placeholder: "输入 off 关闭名称图标，其他内容刷新示例", OnChange: update, Attrs: templ.Attributes{"aria-label": "替换反馈表单"}}),
		antgo.Region("feedback-editor", FeedbackBody("initial", validator)),
		config.Provider(config.Props{ID: "feedback-rtl", Direction: config.RTL}, form.New(form.Props[FeedbackValues]{ID: "feedback-rtl-form", Class: "demo-feedback-form", Layout: "vertical"}, form.Item(form.ItemProps{Label: "RTL 错误反馈", HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusError)}, input.New(input.Props{ID: "feedback-rtl-input", DefaultValue: option.Some("RTL"), AllowClear: true, Suffix: antgo.Text("后缀")})))),
	))}
}
func FeedbackBody(mode string, validator form.ValidatorRef) templ.Component {
	ref := form.NewRef[FeedbackValues]("feedback-form", option.Value[FeedbackValues]{})
	feedback := mode != "off"
	return form.New(form.Props[FeedbackValues]{Ref: ref, Class: "demo-feedback-form", Layout: "vertical", FeedbackIcons: form.FeedbackIcons{form.StatusWarning: {Content: antgo.Group(antgo.Text("警告 "), form.FeedbackText(form.FeedbackTextProps{Source: form.FeedbackWarningCount}))}}},
		form.Item(form.ItemProps{Name: form.Path("name"), Label: "异步默认图标", HasFeedback: option.Some(feedback), Rules: []form.Rule{form.Required("请输入名称"), {Validator: validator}}}, input.New(input.Props{ID: "feedback-name", AllowClear: true, Suffix: antgo.Text("名称"), Placeholder: "taken 被 Go 校验拒绝"})),
		form.Item(form.ItemProps{Name: form.Path("warning"), Label: "Form 默认警告图标", HasFeedback: option.Some(true), Rules: []form.Rule{{Min: option.Some(3.0), WarningOnly: option.Some(true), Message: "建议至少三个字符"}}}, input.New(input.Props{ID: "feedback-warning"})),
		form.Item(form.ItemProps{Name: form.Path("custom"), Label: "Item 覆盖与实时错误文本", FeedbackIcons: form.FeedbackIcons{form.StatusError: {Content: antgo.Group(antgo.Text("E"), form.FeedbackText(form.FeedbackTextProps{Source: form.FeedbackErrorCount}), antgo.Text(" "), form.FeedbackText(form.FeedbackTextProps{Source: form.FeedbackErrors, Separator: " / "}))}}, Rules: []form.Rule{{Min: option.Some(3.0), Message: "至少三个字符"}}}, input.New(input.Props{ID: "feedback-custom"})),
		form.Item(form.ItemProps{Name: form.Path("silent"), Label: "隐藏指定错误图标", FeedbackIcons: form.FeedbackIcons{form.StatusError: {Hidden: true}}, Rules: []form.Rule{form.Required("此项必填")}}, input.New(input.Props{ID: "feedback-silent"})),
		form.Item(form.ItemProps{Name: form.Path("override"), Label: "显式成功状态（仍会执行校验）", HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusSuccess), Rules: []form.Rule{form.Required("仍然必填")}}, input.New(input.Props{ID: "feedback-override"})),
		form.Item(form.ItemProps{ID: "feedback-parent", Label: "NoStyle 继承父图标", HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusWarning)},
			form.Item(form.ItemProps{Name: form.Path("nested"), NoStyle: true, ValidateStatus: option.Some(form.StatusError)}, input.New(input.Props{ID: "feedback-nested"})),
		),
		form.Item(form.ItemProps{Name: form.Path("disabled"), Label: "禁用字段的错误反馈", HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusError)}, input.New(input.Props{ID: "feedback-disabled", Disabled: option.Some(true)})),
		button.New(button.Props{ID: "feedback-submit", HTMLType: button.Submit}, antgo.Text("校验全部字段")),
		button.New(button.Props{ID: "feedback-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("重置反馈")),
		button.New(button.Props{ID: "feedback-server-error", OnClick: event.Do[button.Click](ref.SetFields(form.FieldData{Name: form.Path("name"), Errors: []string{"服务端字段错误"}, Touched: option.Some(true)}))}, antgo.Text("设置字段错误")),
		button.New(button.Props{ID: "feedback-validated", OnClick: event.Do[button.Click](ref.SetFields(form.FieldData{Name: form.Path("name"), Errors: []string{}, Touched: option.Some(false), Validating: option.Some(false)}))}, antgo.Text("设置已校验未触碰")),
		button.New(button.Props{ID: "feedback-empty-errors", OnClick: event.Do[button.Click](ref.SetFields(form.FieldData{Name: form.Path("name"), Errors: []string{}, Touched: option.Some(false)}))}, antgo.Text("仅清空错误")),
	)
}
