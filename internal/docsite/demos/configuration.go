package demos

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

func configurationPanel(id, title string, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		scope, err := config.ScopeID(ctx)
		if err != nil {
			return err
		}
		detail := fmt.Sprintf("prefix=%s · size=%s · disabled=%t · dir=%s · locale=%s", settings.PrefixCls, settings.ComponentSize, settings.ComponentDisabled, settings.Direction, settings.Locale.Name())
		return configurationPanelTemplate(id, title, scope, string(settings.Direction), detail, antgo.Group(children...)).Render(ctx, w)
	})
}
func Configuration(update event.Binding[input.Change]) ([]Scenario, error) {
	messageRef := message.NewRef("config-message-holder")
	language, err := locale.ZhCN().With(map[string]any{"DatePicker": map[string]any{"lang": map[string]any{"clear": "清空文本"}}})
	if err != nil {
		return nil, err
	}
	shared := state.New("config-shared-value", "受控共享值")
	parent := config.Provider(config.Props{ID: "config-parent", PrefixCls: "acme", ComponentSize: config.Large, ComponentDisabled: option.Some(true), Direction: config.RTL, Locale: locale.ArEG()},
		configurationPanel("config-parent-panel", "父级：Arabic / RTL / Large / Disabled",
			button.New(button.Props{ID: "config-parent-button", Type: button.Primary}, antgo.Text("继承禁用")),
			input.New(input.Props{ID: "config-parent-input", DefaultValue: option.Some("禁用输入"), AllowClear: true}),
			checkbox.New(checkbox.Props{ID: "config-parent-check"}, antgo.Text("禁用复选框")),
			message.NewHolder(message.HolderProps{Ref: messageRef}),
			button.New(button.Props{ID: "config-portal", Type: button.Primary, Disabled: option.Some(false), OnClick: event.Do[button.Click](messageRef.Success("消息继承 Arabic / RTL / acme"))}, antgo.Text("显式启用并显示消息")),
			button.New(button.Props{ID: "config-parent-dark", Disabled: option.Some(false), OnClick: event.Do[button.Click](config.SetTheme("config-parent", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}}))}, antgo.Text("切换暗色保留配置")),
			config.Provider(config.Props{ID: "config-enabled", ComponentDisabled: option.Some(false)}, configurationPanel("config-enabled-panel", "子级：显式 false，其余继承",
				button.New(button.Props{ID: "config-enabled-button", Type: button.Primary}, antgo.Text("继承大号")),
				input.New(input.Props{ID: "config-enabled-input", Bind: state.Bind(shared), AllowClear: true}),
				checkbox.New(checkbox.Props{ID: "config-enabled-check"}, antgo.Text("可用复选框")),
				config.Provider(config.Props{ID: "config-chinese", Locale: language}, configurationPanel("config-chinese-panel", "中文覆盖与单组件参数",
					input.New(input.Props{ID: "config-chinese-input", Bind: state.Bind(shared), AllowClear: true, Size: "small"}),
					button.New(button.Props{ID: "config-custom-prefix", PrefixCls: "standalone", Size: button.Small, Type: button.Primary}, antgo.Text("独立前缀")),
					button.New(button.Props{ID: "config-unicode-prefix", PrefixCls: "界面", Size: button.Small, Type: button.Primary}, antgo.Text("中文前缀")),
					button.New(button.Props{ID: "config-loading", PrefixCls: "delayed", Loading: button.LoadingConfig{Active: true, Delay: 300}}, antgo.Text("自定义前缀加载")),
					antgo.Region("config-editor", ConfigurationRegionBody("initial")),
				)),
			)),
			config.Provider(config.Props{ID: "config-theme-reset", Theme: &theme.Config{Inherit: option.Some(false)}}, configurationPanel("config-theme-reset-panel", "仅重置主题，通用配置继续继承", button.New(button.Props{ID: "config-theme-reset-button"}, antgo.Text("仍然禁用")))),
			config.Provider(config.Props{ID: "config-reset", PrefixCls: "ant", ComponentSize: config.Middle, ComponentDisabled: option.Some(false), Direction: config.LTR, Locale: locale.EnUS()}, configurationPanel("config-reset-panel", "显式重置通用配置", button.New(button.Props{ID: "config-reset-button", Type: button.Primary}, antgo.Text("Default size")), input.New(input.Props{ID: "config-reset-input", DefaultValue: option.Some("English clear"), AllowClear: true}))),
		))
	return []Scenario{
		{ID: "configuration-slots", Title: "前缀中的独立输入", Description: "区号与电话号码各自管理输入与清除，嵌套插槽保持独立。", Content: input.New(input.Props{ID: "config-slot-outer", DefaultValue: option.Some("12345678"), AllowClear: true, Prefix: input.New(input.Props{ID: "config-slot-inner", Class: "config-code-input", DefaultValue: option.Some("86"), AllowClear: true})})},
		{ID: "configuration-region", Title: "外部发起 Region 更新", Description: "输入版本新增局部设置。服务端恢复目标配置，保留字段和模型。", Content: input.New(input.Props{ID: "config-region-request", OnChange: update, Placeholder: "输入版本更新区域"})},
		{ID: "configuration-scopes", Title: "通用配置作用域", Description: "Provider 不增加 DOM 包装；设置按字段继承，组件参数优先。主题 inherit=false 只重置主题。", Content: parent, Wide: true},
	}, nil
}
func ConfigurationRegionBody(version string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		content := []templ.Component{input.New(input.Props{ID: "config-region-draft", DefaultValue: option.Some("配置区域草稿"), AllowClear: true}), button.New(button.Props{ID: "config-region-button", Type: button.Primary}, antgo.Text("区域主题按钮"))}
		if version != "initial" {
			content = append(content, config.Provider(config.Props{ID: "config-added", PrefixCls: "inner", ComponentSize: config.Small, Direction: config.LTR, Locale: locale.EnUS()}, configurationPanel("config-added-panel", "新增局部配置", input.New(input.Props{ID: "config-added-input", DefaultValue: option.Some("new input"), AllowClear: true}), button.New(button.Props{ID: "config-added-button", Type: button.Primary}, antgo.Text("新增按钮")))))
		}
		return configurationRegionTemplate(version, settings.PrefixCls, string(settings.Direction), settings.Locale.Name(), antgo.Group(content...)).Render(ctx, w)
	})
}
