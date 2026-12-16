package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
)

func WarningRegion(mode string) templ.Component {
	size := switcher.Default
	if mode == "medium" {
		size = switcher.Medium
	}
	if mode == "middle" {
		size = switcher.Middle
	}
	child := warningControlTemplate("区域尺寸兼容", switcher.New(switcher.Props{ID: "warning-region-switch", Size: size, Attrs: templ.Attributes{"aria-label": "区域尺寸兼容开关", "title": mode}}))
	switch mode {
	case "strict":
		return config.Provider(config.Props{ID: "warning-region-scope", Warning: &config.WarningConfig{Strict: option.Some(true)}}, child)
	case "empty":
		return config.Provider(config.Props{ID: "warning-region-scope", Warning: &config.WarningConfig{}}, child)
	default:
		return child
	}
}
func Warnings(update event.Binding[input.Change], initial string) []Scenario {
	size := switcher.Default
	if initial == "medium" {
		size = switcher.Medium
	}
	control := func(id, label string) templ.Component {
		return warningControlTemplate(label, switcher.New(switcher.Props{ID: id, Size: size, Attrs: templ.Attributes{"aria-label": label}}))
	}
	return []Scenario{{ID: "development-warnings", Title: "尺寸迁移与开发诊断", Description: "开发模式会提示将 Switch 的 default 改为 medium。strict=false 将弃用信息聚合成一条警告；局部空对象恢复逐条诊断。两种尺寸的显示和交互保持一致。", Wide: true, Content: config.Provider(config.Props{ID: "warning-scope", Warning: &config.WarningConfig{Strict: option.Some(false)}}, themePanel("warning-panel", "共享配置与迁移",
		themeButton("warning-dark", "暗色", config.SetTheme("warning-scope", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})),
		themeButton("warning-compact", "紧凑", config.SetTheme("warning-scope", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
		control("warning-aggregate-a", "聚合弃用提示"), control("warning-aggregate-b", "聚合重复项"),
		config.Provider(config.Props{ID: "warning-inherit", Theme: &theme.Config{Inherit: option.Some(false)}}, control("warning-inherited", "独立主题仍继承诊断配置")),
		config.Provider(config.Props{ID: "warning-empty", Warning: &config.WarningConfig{}}, control("warning-strict", "空配置恢复严格模式")),
		config.Provider(config.Props{ID: "warning-true", Warning: &config.WarningConfig{Strict: option.Some(true)}}, control("warning-strict-duplicate", "严格模式重复项")),
		warningControlTemplate("标准 medium", switcher.New(switcher.Props{ID: "warning-medium", Size: switcher.Medium, Attrs: templ.Attributes{"aria-label": "标准 medium"}})),
		warningControlTemplate("兼容 middle", switcher.New(switcher.Props{ID: "warning-middle", Size: switcher.Middle, Attrs: templ.Attributes{"aria-label": "兼容 middle"}})),
		input.New(input.Props{ID: "warning-update", OnChange: update, Placeholder: "aggregate / strict / empty / medium / middle", Attrs: templ.Attributes{"aria-label": "更新区域诊断配置"}}),
		antgo.Region("warning-editor", WarningRegion(initial)),
	))}}
}
