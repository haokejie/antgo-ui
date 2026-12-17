package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
)

type MessageValues struct {
	Name   string `json:"name,omitempty"`
	Email  string `json:"email,omitempty"`
	Range  string `json:"range,omitempty"`
	Custom string `json:"custom,omitempty"`
}

func MessageForm() Scenario {
	return Scenario{ID: "form-messages", Title: "校验模板与字段变量", Description: "locale、ConfigProvider、Form 和 Rule 依次提供消息。模板按嵌套键合并；Item 可覆盖 label/name 或增加变量，反斜杠保留占位文本，所有消息只输出为文本。", Wide: true,
		Content: config.Provider(config.Props{ID: "message-parent", Form: &config.FormConfig{ValidateMessages: config.ValidateMessages{"required": "父级 ${label} 必填", "types": map[string]any{"email": "父级邮箱格式"}, "string": map[string]any{"min": "父级 ${label} 至少 ${min} 字"}}}},
			config.Provider(config.Props{ID: "message-child", Locale: locale.EnUS(), Theme: &theme.Config{Inherit: option.Some(false)}, Form: &config.FormConfig{ValidateMessages: config.ValidateMessages{"types": map[string]any{"email": "局部 ${label} 邮箱格式"}}}},
				form.New(form.Props[MessageValues]{ID: "messages-form", Layout: "vertical", Class: "docs-form demo-local-surface", ValidateMessages: config.ValidateMessages{"required": "表单 ${label} 必填", "string": map[string]any{"max": "表单 ${label} 至多 ${max} 字"}}},
					form.Item(form.ItemProps{Name: form.Path("name"), Label: "姓名", MessageVariables: map[string]string{"label": "显示名"}, Rules: []form.Rule{{Required: option.Some(true)}}}, input.New(input.Props{ID: "messages-name"})),
					form.Item(form.ItemProps{Name: form.Path("email"), Label: "邮箱", Rules: []form.Rule{{Type: "email"}}}, input.New(input.Props{ID: "messages-email"})),
					form.Item(form.ItemProps{Name: form.Path("range"), Label: "长度", Rules: []form.Rule{{Min: option.Some(5.0)}, {Max: option.Some(8.0)}}}, input.New(input.Props{ID: "messages-range"})),
					form.Item(form.ItemProps{Name: form.Path("custom"), Label: "自定义", MessageVariables: map[string]string{"label": "变量标签", "another": "附加变量"}, Rules: []form.Rule{{Required: option.Some(true), Message: "显式 ${label} / ${another} / \\${label} / ${missing}"}}}, input.New(input.Props{ID: "messages-custom"})),
					button.New(button.Props{ID: "messages-submit", HTMLType: button.Submit}, antgo.Text("验证消息模板")),
				),
				form.New(form.Props[MessageValues]{ID: "messages-inherited", Layout: "vertical", Class: "docs-form demo-local-surface"},
					form.Item(form.ItemProps{Name: form.Path("name"), Label: "继承字段", Rules: []form.Rule{{Required: option.Some(true)}}}, input.New(input.Props{ID: "messages-inherited-name"})),
					button.New(button.Props{ID: "messages-inherited-submit", HTMLType: button.Submit}, antgo.Text("验证父级模板")),
				),
			),
		),
	}
}
