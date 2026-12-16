package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
)

type SwitchContractValues struct {
	Enabled bool `json:"enabled"`
}

func SwitchContractRegion(mode string) templ.Component {
	return switcher.New(switcher.Props{ID: "switch-contract-region-control", Loading: mode != "normal", Attrs: templ.Attributes{"aria-label": "区域图标配置", "title": mode}})
}
func SwitchContracts(change event.Binding[switcher.Change], update event.Binding[input.Change]) []Scenario {
	field := form.NewRef("switch-contract-form", option.Some(SwitchContractValues{}))
	native := Scenario{ID: "switch-native-contracts", Title: "原生按钮与 Form Reset", Description: "普通 HTML form.reset() 重置原生输入，不重置自持状态的 Switch。AntGo Form 只重置受管命名字段，未命名开关保留状态。方向键按浏览器数字键码激活；title、tabindex、ARIA 使用 Attrs。", Wide: true, Content: antgo.Group(
		switchNativeForm(change),
		form.New(form.Props[SwitchContractValues]{Ref: field, Layout: "vertical"},
			form.Item(form.ItemProps{Name: form.Path("enabled"), Label: "受管开关"}, switcher.New(switcher.Props{ID: "switch-contract-managed", OnChange: change})),
			switcher.New(switcher.Props{ID: "switch-contract-unmanaged", OnChange: change, Attrs: templ.Attributes{"aria-label": "Form 内未命名开关"}}),
			button.New(button.Props{ID: "switch-contract-reset", HTMLType: button.Reset}, antgo.Text("重置受管字段")),
		),
	)}
	var icons []templ.Component
	icons = append(icons,
		themeButton("switch-icons-no-motion", "关闭过渡", config.SetTheme("switch-contracts-scope", theme.Config{Token: theme.Token{"motion": false}})),
		themeButton("switch-icons-dark", "暗色紧凑", config.SetTheme("switch-contracts-scope", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}})),
		switcher.New(switcher.Props{ID: "switch-icon-loading", Loading: true, Attrs: templ.Attributes{"aria-label": "继承图标前缀"}}),
		switcher.New(switcher.Props{ID: "switch-icon-small", Loading: true, Size: switcher.Small, Attrs: templ.Attributes{"aria-label": "Small 图标"}}),
		switcher.New(switcher.Props{ID: "switch-size-middle", Size: switcher.Middle, Attrs: templ.Attributes{"aria-label": "middle 兼容尺寸", "title": "title 与 tabindex", "tabindex": -1}}),
		switcher.New(switcher.Props{ID: "switch-size-medium", Size: switcher.Medium, OnChange: change, Attrs: templ.Attributes{"aria-label": "medium 标准尺寸"}, CheckedChildren: switchContractLabel(true), UncheckedChildren: switchContractLabel(false)}),
		button.New(button.Props{ID: "switch-icon-button", Loading: button.LoadingConfig{Active: true}}, antgo.Text("加载")),
		button.New(button.Props{ID: "switch-icon-custom", Loading: button.LoadingConfig{Active: true, Icon: switchCustomIcon()}}, antgo.Text("自定义图标")),
		input.New(input.Props{ID: "switch-size-input", Size: "medium", Placeholder: "medium 输入框"}),
		config.Provider(config.Props{ID: "switch-icons-nested", IconPrefixCls: "nested", Theme: &theme.Config{Inherit: option.Some(false)}}, switcher.New(switcher.Props{ID: "switch-icon-nested", Loading: true, Attrs: templ.Attributes{"aria-label": "独立主题继承图标"}})),
		config.Provider(config.Props{ID: "switch-icons-empty", IconPrefixCls: ""}, switcher.New(switcher.Props{ID: "switch-icon-empty", Loading: true, Attrs: templ.Attributes{"aria-label": "空图标前缀继承"}})),
		config.Provider(config.Props{ID: "switch-icons-default", IconPrefixCls: "anticon", ComponentSize: config.Small}, switcher.New(switcher.Props{ID: "switch-icon-default", Loading: true, Attrs: templ.Attributes{"aria-label": "显式默认图标"}})),
		input.New(input.Props{ID: "switch-contract-update", OnChange: update, Placeholder: "normal / loading", Attrs: templ.Attributes{"aria-label": "更新图标区域"}}),
		antgo.Region("switch-contract-editor", SwitchContractRegion("loading")),
	)
	icons = append(icons, form.New(form.Props[SwitchContractValues]{ID: "switch-icon-form", Layout: "vertical"},
		form.Item(form.ItemProps{Label: "成功", HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusSuccess)}, input.New(input.Props{ID: "switch-icon-success", Placeholder: "内置成功图标"})),
		form.Item(form.ItemProps{Label: "警告", HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusWarning)}, input.New(input.Props{ID: "switch-icon-warning", Placeholder: "内置警告图标"})),
		form.Item(form.ItemProps{Label: "错误", HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusError)}, input.New(input.Props{ID: "switch-icon-error", Placeholder: "内置错误图标"})),
		form.Item(form.ItemProps{Label: "校验中", HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusValidating)}, input.New(input.Props{ID: "switch-icon-validating", Placeholder: "内置校验图标"})),
	))
	shared := Scenario{ID: "switch-shared-contracts", Title: "图标前缀与显式尺寸", Description: "IconPrefixCls 独立于组件 PrefixCls 和 theme.inherit，支持根配置、嵌套继承与 Region 恢复。内置 Switch/Button Loading 和 Form 反馈图标共用同一标记、ARIA 与旋转规则；自定义图标由调用者控制。medium 与 middle 等价显示，默认配置仍保留 middle。", Wide: true, Content: config.Provider(config.Props{ID: "switch-contracts-scope", PrefixCls: "custom", IconPrefixCls: "glyph", ComponentSize: config.Medium}, themePanel("switch-contracts-panel", "共享图标和尺寸", icons...))}
	return []Scenario{native, shared}
}
