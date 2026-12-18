package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/result"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

func RootComponentConfig() config.Props {
	return config.Props{
		Radio:  &semantic.Config{Class: "root-radio-default", Styles: semantic.Styles{"label": {"font-weight": "600"}}},
		Result: &semantic.Config{Class: "root-result-default", Style: semantic.Style{"padding": "20px"}, Styles: semantic.Styles{"title": {"color": "#0958d9"}}},
		Tag:    &config.TagConfig{Config: semantic.Config{Class: "root-tag-default"}, Variant: "filled", Closable: option.Some(true), CloseIcon: providerIcon("close"), CloseAttrs: map[string]string{"aria-label": "关闭根标签"}},
		Alert:  &config.AlertConfig{Config: semantic.Config{Class: "root-alert-default", Styles: semantic.Styles{"title": {"font-weight": "600"}}}, Variant: "outlined", InfoIcon: providerIcon("info-circle"), Close: &config.AlertCloseConfig{Icon: providerIcon("close"), Attrs: map[string]string{"aria-label": "关闭根提示"}}},
	}
}
func rootComponentGroup(prefix string) templ.Component {
	return antgo.Group(
		radio.New(radio.Props{ID: prefix + "-radio"}, antgo.Text("保留本地选中状态")),
		tag.New(tag.Props{ID: prefix + "-tag"}, antgo.Text("项目标签")),
		alert.New(alert.Props{ID: prefix + "-alert", Title: content.Text("根配置提供提示图标与关闭按钮"), ShowIcon: option.Some(true)}),
		result.New(result.Props{ID: prefix + "-result", Status: "info", Title: content.Text("配置在当前作用域生效"), SubTitle: content.Text("Radio、Tag、Alert 与 Result 共同继承页面默认值。")}),
	)
}
func RootConfiguration(update event.Binding[input.Change]) []Scenario {
	return []Scenario{
		{ID: "root-config-inherited", Title: "页面默认值", Description: "四类组件直接消费 PageProps.Config；没有额外 Provider 包装。", Wide: true, Content: rootComponentGroup("root-inherited")},
		{ID: "root-config-empty", Title: "空对象清除继承", Description: "非 nil 空对象整体替换该组件的默认值；无关闭默认值，语义样式也随之清除。", Wide: true, Content: config.Provider(config.Props{ID: "root-empty", Radio: &semantic.Config{}, Result: &semantic.Config{}, Tag: &config.TagConfig{}, Alert: &config.AlertConfig{}}, rootComponentGroup("root-empty"))},
		{ID: "root-config-local", Title: "局部对象替换", Description: "局部普通 class 替换根默认对象，组件自身参数仍可叠加。", Wide: true, Content: config.Provider(config.Props{ID: "root-local", Radio: &semantic.Config{Class: "local-radio"}, Result: &semantic.Config{Class: "local-result"}, Tag: &config.TagConfig{Config: semantic.Config{Class: "local-tag"}}, Alert: &config.AlertConfig{Config: semantic.Config{Class: "local-alert"}}}, rootComponentGroup("root-local"))},
		{ID: "root-config-region", Title: "Region 恢复页面配置", Description: "输入任意版本更新区域；reset 新增空局部覆盖，bad 返回失败。编辑草稿或选中 Radio 后再更新，状态继续保留。", Wide: true, Content: antgo.Group(input.New(input.Props{ID: "root-config-request", OnChange: update, Placeholder: "输入版本 / reset / bad"}), antgo.Region("root-config-editor", RootConfigRegion("initial")))},
	}
}
func RootConfigRegion(version string) templ.Component {
	body := antgo.Group(input.New(input.Props{ID: "root-config-draft", DefaultValue: option.Some("区域草稿")}), rootConfigVersion(version), rootComponentGroup("root-region"))
	if version == "reset" {
		return config.Provider(config.Props{ID: "root-region-reset", Radio: &semantic.Config{}, Result: &semantic.Config{}, Tag: &config.TagConfig{}, Alert: &config.AlertConfig{}}, body)
	}
	if version == "bad" {
		return config.Provider(config.Props{Alert: &config.AlertConfig{Variant: "invalid"}}, body)
	}
	return body
}
