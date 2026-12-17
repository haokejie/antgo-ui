package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

// ButtonAppearance exercises the public API used by the native conformance oracle.
func ButtonAppearance() []Scenario {
	disabled := state.New("button-appearance-disabled", false)
	result := []Scenario{
		{ID: "button-appearance", Title: "颜色与外观", Description: "默认、主要、危险与所有预设颜色均支持六种外观。悬浮、按下和键盘聚焦显示对应状态。", Wide: true, Content: buttonColorMatrix("btn77", []string{"default", "primary", "danger", "blue", "purple", "cyan", "green", "magenta", "pink", "red", "orange", "yellow", "volcano", "geekblue", "gold", "lime"})},
		{ID: "button-geometry", Title: "尺寸、形状与图标", Description: "仅图标按钮保持方形；圆角尺寸随按钮高度变化。延迟加载后自动应用仅图标布局。", Wide: true, Content: antgo.Group(
			button.New(button.Props{ID: "btn77-small", Size: button.Small}, antgo.Text("Small")),
			button.New(button.Props{ID: "btn77-large", Size: button.Large}, antgo.Text("Large")),
			button.New(button.Props{ID: "btn77-round", Shape: button.Round}, antgo.Text("Round")),
			button.New(button.Props{ID: "btn77-circle", Shape: button.Circle, Icon: buttonSearchIcon(), Attrs: templ.Attributes{"aria-label": "圆形搜索"}}),
			button.New(button.Props{ID: "btn77-icon-only", Icon: buttonSearchIcon(), Attrs: templ.Attributes{"aria-label": "搜索"}}),
			button.New(button.Props{ID: "btn77-icon-end", Icon: buttonSearchIcon(), IconPlacement: button.End}, antgo.Text("Search")),
			button.New(button.Props{ID: "btn77-loading-only", Loading: button.LoadingConfig{Active: true, Delay: 300}, Attrs: templ.Attributes{"aria-label": "加载中"}}),
			button.New(button.Props{ID: "btn77-block", Block: true, Type: button.Primary}, antgo.Text("Block")),
		)},
		{ID: "button-appearance-states", Title: "幽灵、链接与动态禁用", Description: "幽灵外观保留透明背景；文本和链接忽略 Ghost。禁用由同一个模型驱动，样式和原生可用性同步更新。", Wide: true, Content: antgo.Group(
			element.New("div", element.Props{Style: semantic.Style{"padding": "16px", "background": "#25324a"}}, button.New(button.Props{ID: "btn77-ghost", Ghost: true, Type: button.Primary}, antgo.Text("Ghost"))),
			button.New(button.Props{ID: "btn77-disabled", Disabled: option.Some(true)}, antgo.Text("Disabled")),
			button.New(button.Props{ID: "btn77-disabled-link", Href: "/getting-started", Type: button.Link, Disabled: option.Some(true)}, antgo.Text("Disabled link")),
			button.New(button.Props{ID: "btn77-link", Href: "/getting-started", Type: button.Link}, antgo.Text("Link")),
			button.New(button.Props{ID: "btn77-live", Color: "purple", Variant: button.Filled, DisabledWhen: state.Truth(disabled)}, antgo.Text("Live state")),
			button.New(button.Props{ID: "btn77-toggle", OnClick: event.Do[button.Click](state.Toggle(disabled))}, antgo.Text("切换禁用")),
		)},
	}
	for _, name := range []string{"dark", "compact", "dark-compact", "custom", "rtl"} {
		settings := config.Props{ID: "button-appearance-" + name}
		switch name {
		case "dark":
			settings.Theme = &theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}}
		case "compact":
			settings.Theme = &theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}}
		case "dark-compact":
			settings.Theme = &theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}}
		case "custom":
			settings.Theme = &theme.Config{Algorithm: []theme.Algorithm{theme.DefaultAlgorithm}, Token: theme.Token{"colorPrimary": "#8752b8", "controlHeight": 36}, Components: map[string]theme.Component{"Button": {Token: theme.Token{"defaultBg": "#fff9e6", "defaultColor": "#4a3610", "defaultHoverBg": "#fff1bd", "borderColorDisabled": "#93866c", "onlyIconSize": 20, "onlyIconSizeSM": 18, "onlyIconSizeLG": 24, "paddingInline": 20, "iconGap": 12}}}}
		case "rtl":
			settings.Direction = config.RTL
		}
		result = append(result, Scenario{ID: "button-theme-" + name, Title: map[string]string{"dark": "暗色主题", "compact": "紧凑主题", "dark-compact": "暗色与紧凑组合", "custom": "自定义主题变量", "rtl": "RTL 配置"}[name], Description: "局部 Provider 使用相同的公开 Button 参数；主题变量按作用域继承。", Wide: true, Content: config.Provider(settings, themePanel("button-appearance-panel-"+name, "Button · "+name, buttonColorMatrix("theme77-"+name, []string{"default", "primary", "danger", "blue"}), button.New(button.Props{ID: "theme77-" + name + "-icon", Icon: buttonSearchIcon(), Attrs: templ.Attributes{"aria-label": "主题图标按钮"}})))})
	}
	return result
}

func buttonColorMatrix(prefix string, colors []string) templ.Component {
	rows := make([]templ.Component, 0, len(colors))
	for _, color := range colors {
		items := []templ.Component{element.New("span", element.Props{Style: semantic.Style{"width": "72px"}}, antgo.Text(color))}
		for _, variant := range []button.Variant{button.Solid, button.Outlined, button.DashedVariant, button.Filled, button.TextVariant, button.LinkVariant} {
			items = append(items, button.New(button.Props{ID: prefix + "-" + color + "-" + string(variant), Color: color, Variant: variant}, antgo.Text(string(variant))))
		}
		rows = append(rows, element.New("div", element.Props{Class: "button-color-row", Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px", "align-items": "center", "margin-block": "8px"}}, items...))
	}
	return element.New("div", element.Props{Style: semantic.Style{"width": "100%"}}, rows...)
}
func buttonSearchIcon() templ.Component {
	return icons.Builtin("search", templ.Attributes{})
}
