package demos

import (
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

func spaceButton(id, label string) templ.Component {
	return button.New(button.Props{ID: id}, antgo.Text(label))
}
func SpaceRegion(mode, cell string) templ.Component {
	if mode == "input" {
		return input.New(input.Props{ID: "space-cell-" + cell + "-input", DefaultValue: option.Some("保留草稿"), Attrs: templ.Attributes{"aria-label": "紧凑区域草稿"}})
	}
	if mode == "addon" {
		return space.Addon(space.AddonProps{ID: "space-cell-" + cell + "-addon", Variant: "filled", Status: "warning"}, antgo.Text("区域附加单元"))
	}
	prefix := ""
	if mode == "custom" {
		prefix = "regional-btn"
	}
	return button.New(button.Props{PrefixCls: prefix, ID: "space-cell-" + cell + "-button", Style: semantic.Style{"min-width": "80px"}}, antgo.Text(mode))
}
func spaceTheme(algorithm theme.Algorithm) theme.Config {
	return theme.Config{Algorithm: []theme.Algorithm{algorithm}, CSSVar: &theme.CSSVar{Prefix: option.Some("SpaceBrand"), Key: "space-brand"}}
}
func Spaces(update event.Binding[input.Change]) []Scenario {
	toggle := state.New("space-owner-toggle", false)
	return []Scenario{
		{ID: "space-basic-demo", Title: "逻辑子项与方向", Description: "每个 Go 参数是一个逻辑元素；templ 使用 Child 明确边界。Space 增加 item 包装，保留原生方向与对齐。", Wide: true, Content: antgo.Group(space.New(space.Props{ID: "space-horizontal"}, spaceButton("space-basic-a", "Button"), antgo.Text("普通文本"), spaceButton("space-basic-b", "操作")), space.New(space.Props{ID: "space-vertical", Orientation: space.Vertical}, antgo.Text("垂直项目"), spaceButton("space-basic-c", "下一步")), spaceTemplItems())},
		{ID: "space-size-demo", Title: "间距、换行和覆盖", Description: "small / medium / middle / large 读取 padding token；数值对指定列与行，0 不写 gap。普通 Style 最后覆盖。", Wide: true, Content: antgo.Group(space.New(space.Props{ID: "space-small", Size: "small"}, antgo.Text("A"), antgo.Text("B")), space.New(space.Props{ID: "space-middle", Size: "medium"}, antgo.Text("A"), antgo.Text("B")), space.New(space.Props{ID: "space-large", Size: "large"}, antgo.Text("A"), antgo.Text("B")), space.New(space.Props{ID: "space-zero", Size: 0}, antgo.Text("A"), antgo.Text("B")), space.New(space.Props{ID: "space-pair", Size: [2]any{12, 20}, Wrap: true, Style: semantic.Style{"width": "160px"}}, spaceButton("space-wrap-a", "项目一"), spaceButton("space-wrap-b", "项目二"), spaceButton("space-wrap-c", "项目三")), space.New(space.Props{ID: "space-gap-style", Size: 12, Wrap: true, Style: semantic.Style{"column-gap": "23px", "row-gap": "19px", "flex-wrap": "nowrap"}}, antgo.Text("样式"), antgo.Text("优先")))},
		{ID: "space-presence-demo", Title: "空内容与分隔符", Description: "Value 区分标量和元素；布尔、空串无 item，0 保留。返回空的 Child 仍有隐藏包装，可留下分隔符。separator=0 是裸文本。", Wide: true, Content: spacePresence()},
		{ID: "space-provider-demo", Title: "配置和语义样式", Description: "Space 配置只作用普通 Space。空对象整体重置，数值 gap 在语义样式之前合并；函数读已合并的 size / orientation / align。", Wide: true, Content: config.Provider(config.Props{ID: "space-provider", ComponentSize: config.Small, Space: &config.SpaceConfig{Config: semantic.Config{Class: "space-provider-class", Style: semantic.Style{"column-gap": "19px"}}, Size: "large"}}, space.New(space.Props{ID: "space-provider-inherited"}, antgo.Text("继承"), antgo.Text("配置")), config.Provider(config.Props{ID: "space-provider-reset", Space: &config.SpaceConfig{}}, space.New(space.Props{ID: "space-provider-cleared"}, antgo.Text("重置"), antgo.Text("small"))), space.New(space.Props{ID: "space-semantics", Styles: semantic.Styles{"item": {"font-weight": "600"}}, Style: semantic.Style{"column-gap": "27px"}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
			p := info.Props.(space.Props)
			class := "merged-invalid"
			if p.Size == "large" && p.Align == "center" && p.Orientation == space.Horizontal {
				class = "merged-valid"
			}
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": class, "item": "space-semantic-item"}, Styles: semantic.Styles{"root": {"column-gap": "21px"}, "item": {"color": "#0050b3"}}}
		}}, antgo.Text("语义"), antgo.Text("子项")))},
		{ID: "space-compact-demo", Title: "紧凑输入与操作", Description: "Compact 不加 item 包装。Button/Input 继承 cell size，边界合并依照逻辑元素；Addon 保留自己的状态和 variant。", Wide: true, Content: antgo.Group(space.Compact(space.CompactProps{ID: "compact-search", Block: true}, space.Addon(space.AddonProps{ID: "compact-addon-first"}, antgo.Text("https://")), input.New(input.Props{ID: "compact-input", DefaultValue: option.Some("example.com"), Attrs: templ.Attributes{"aria-label": "紧凑输入"}}), button.New(button.Props{ID: "compact-submit", Type: button.Primary}, antgo.Text("搜索"))), space.Compact(space.CompactProps{ID: "compact-primary"}, button.New(button.Props{ID: "compact-primary-a", Type: button.Primary}, antgo.Text("A")), button.New(button.Props{ID: "compact-primary-b", Type: button.Primary}, antgo.Text("B")), button.New(button.Props{ID: "compact-primary-c", Type: button.Primary}, antgo.Text("C"))), space.Compact(space.CompactProps{ID: "compact-style"}, button.New(button.Props{ID: "compact-styled", Style: semantic.Style{"border-radius": "13px", "margin-inline-end": "11px", "transition": "opacity 1s"}}, antgo.Text("显式样式")), button.New(button.Props{ID: "compact-style-peer", Disabled: option.Some(true), Style: semantic.Style{"z-index": "9"}}, antgo.Text("禁用样式覆盖"))))},
		{ID: "space-compact-nested-demo", Title: "嵌套、大小与清空", Description: "内层 Compact 默认取 Provider size，而非外层 size；first/last 延续外层边界。NoCompactStyle 显式清空紧凑上下文。", Wide: true, Content: antgo.Group(space.Compact(space.CompactProps{ID: "compact-outer", Size: config.Small}, spaceButton("compact-outer-a", "外层 small"), space.Compact(space.CompactProps{ID: "compact-inner"}, spaceButton("compact-inner-a", "内层默认"), spaceButton("compact-inner-b", "内层末项")), spaceButton("compact-outer-b", "外层末项")), spaceCompactTempl(), spaceMixedItems(), space.Compact(space.CompactProps{ID: "compact-vertical", Orientation: space.Vertical}, spaceButton("compact-vertical-a", "第一项"), spaceButton("compact-vertical-b", "第二项"), spaceButton("compact-vertical-c", "第三项")), space.Compact(space.CompactProps{ID: "compact-vertical-inputs", Orientation: space.Vertical}, input.New(input.Props{ID: "compact-vertical-input-a", Placeholder: "纵向 Input 保留圆角"}), input.New(input.Props{ID: "compact-vertical-input-b", Placeholder: "按固定上游不拼缝"})))},
		{ID: "space-addon-demo", Title: "附加单元的状态与主题", Description: "Addon 独立使用 Addon token，disabled 只改变视觉，仍是可交互 div。透明变体、error/warning 和 small/large 各有原生规则。", Wide: true, Content: antgo.Group(space.Compact(space.CompactProps{ID: "addon-filled", Size: config.Small}, space.Addon(space.AddonProps{ID: "addon-error", Variant: "filled", Status: "error"}, antgo.Text("错误")), input.New(input.Props{ID: "addon-error-input"}), space.Addon(space.AddonProps{ID: "addon-disabled", Variant: "filled", Status: "error", Disabled: true, Attrs: templ.Attributes{"tabindex": 0}}, antgo.Text("禁用视觉"))), space.Addon(space.AddonProps{ID: "addon-borderless", Variant: "borderless"}, antgo.Text("borderless")), space.Addon(space.AddonProps{ID: "addon-underlined", Variant: "underlined"}, antgo.Text("underlined")), config.Provider(config.Props{ID: "addon-provider-ignored", ComponentSize: config.Large, ComponentDisabled: option.Some(true), Space: &config.SpaceConfig{Size: 32}}, space.Addon(space.AddonProps{ID: "addon-standalone"}, antgo.Text("独立 Addon 不继承 size/disabled"))), spaceAddonAudit(), spaceVariablePriority())},
		{ID: "space-owner-demo", Title: "共享样式的所有权", Description: "只有实际紧凑 Button 安装对应前缀的结构 hook；最后一个 owner 销毁清理，共享锚点和失败恢复保持顺序。", Wide: true, Content: antgo.Group(space.Compact(space.CompactProps{ID: "compact-owner"}, button.New(button.Props{ID: "compact-owner-a", PrefixCls: "owner-btn", OnClick: event.Do[button.Click](state.Toggle(toggle))}, antgo.Text("共享 A")), button.New(button.Props{ID: "compact-owner-b", PrefixCls: "owner-btn"}, antgo.Text("共享 B"))), checkbox.New(checkbox.Props{ID: "compact-owner-toggle", Bind: state.Bind(toggle)}, antgo.Text("单次回调")), space.Compact(space.CompactProps{ID: "compact-anchors-only"}, button.New(button.Props{ID: "compact-anchor-a", PrefixCls: "anchor-btn", Href: "#space-owner-demo"}, antgo.Text("anchor A")), button.New(button.Props{ID: "compact-anchor-b", PrefixCls: "anchor-btn", Href: "#space-owner-demo"}, antgo.Text("anchor B"))))},
		{ID: "space-rtl-demo", Title: "RTL 与宿主排版", Description: "Space/Compact 不额外重置宿主字体或盒模型，RTL 类设置方向；Addon 与实际控件使用自己的 reset。", Wide: true, Content: antgo.Group(config.Provider(config.Props{ID: "space-rtl-provider", Direction: config.RTL}, space.New(space.Props{ID: "space-rtl", Separator: content.Text("|")}, antgo.Text("مرحبا"), antgo.Text("RTL")), space.Compact(space.CompactProps{ID: "compact-rtl"}, space.Addon(space.AddonProps{ID: "compact-rtl-addon"}, antgo.Text("بادئة")), input.New(input.Props{ID: "compact-rtl-input"}), spaceButton("compact-rtl-button", "搜索"))), spaceHost())},
		{ID: "space-region-demo", Title: "独立 Cell 的区域恢复", Description: "同主题下三个目标分别记录 first / middle / last。输入 button/input/addon 替换内容，保留真实紧凑尺寸和边界；清空作用域也可恢复。", Wide: true, Content: antgo.Group(input.New(input.Props{ID: "space-region-editor", DefaultValue: option.Some("button"), OnChange: update, Attrs: templ.Attributes{"aria-label": "紧凑区域内容"}}), space.Compact(space.CompactProps{ID: "compact-regions", Size: config.Small}, antgo.Region("space-region-first", SpaceRegion("button", "first")), antgo.Region("space-region-middle", SpaceRegion("button", "middle")), antgo.Region("space-region-last", SpaceRegion("button", "last"))), space.NoCompactStyle(antgo.Region("space-region-clear", spaceButton("space-region-clear-button", "无紧凑上下文"))))},
		{ID: "space-theme-demo", Title: "动态主题与 Token", Description: "间距、Addon 状态和紧凑连接线均跟随同一作用域更新；共享样式按前缀去重，销毁和失败恢复保留所有权。", Wide: true, Content: config.Provider(config.Props{ID: "space-dynamic-scope", Theme: func() *theme.Config { v := spaceTheme(theme.DefaultAlgorithm); return &v }()}, themePanel("space-theme-panel", "Space · 主题与组合", themeButton("space-theme-default", "默认", config.SetTheme("space-dynamic-scope", spaceTheme(theme.DefaultAlgorithm))), themeButton("space-theme-dark", "暗色", config.SetTheme("space-dynamic-scope", spaceTheme(theme.DarkAlgorithm))), themeButton("space-theme-compact", "紧凑", config.SetTheme("space-dynamic-scope", spaceTheme(theme.CompactAlgorithm))), themeButton("space-theme-gap", "组件间距 31", config.SetToken(config.TokenTarget{Scope: "space-dynamic-scope", Component: "Space", Name: "paddingXS"}, 31)), space.New(space.Props{ID: "space-themed-gap"}, spaceButton("space-themed-a", "主题"), spaceButton("space-themed-b", "间距")), space.Compact(space.CompactProps{ID: "space-themed-controls", Block: true}, space.Addon(space.AddonProps{ID: "space-themed-addon"}, antgo.Text("金额")), input.New(input.Props{ID: "space-themed-input", DefaultValue: option.Some("128.00")}), button.New(button.Props{ID: "space-themed-save", Type: button.Primary}, antgo.Text("确认")))))},
	}
}

func spaceAddonAudit() templ.Component {
	panels := []templ.Component{}
	for _, algorithm := range []theme.Algorithm{theme.DefaultAlgorithm, theme.DarkAlgorithm, theme.CompactAlgorithm} {
		cells := []templ.Component{}
		for _, size := range []config.Size{config.Small, config.Large} {
			for _, variant := range []string{"outlined", "filled", "borderless", "underlined"} {
				for _, status := range []string{"", "error", "warning"} {
					for _, disabled := range []bool{false, true} {
						state := status
						if state == "" {
							state = "normal"
						}
						id := fmt.Sprintf("addon-%s-%s-%s-%s-%t", algorithm, size, variant, state, disabled)
						cell := space.Compact(space.CompactProps{Size: size}, space.Addon(space.AddonProps{ID: id, Variant: variant, Status: status, Disabled: disabled}, antgo.Text("Addon")), input.New(input.Props{ID: id + "-input", Attrs: templ.Attributes{"aria-label": id}}))
						cells = append(cells, spaceAuditCell(id, cell))
					}
				}
			}
		}
		value := theme.Config{Algorithm: []theme.Algorithm{algorithm}, CSSVar: &theme.CSSVar{Prefix: option.Some("audit-" + string(algorithm)), Key: "addon-audit-" + string(algorithm)}}
		scope := "addon-audit-scope-" + string(algorithm)
		panels = append(panels, config.Provider(config.Props{ID: scope, Theme: &value}, spaceAuditGrid(scope, string(algorithm), antgo.Group(cells...))))
	}
	return spaceAuditDetails(antgo.Group(panels...))
}

func spaceVariablePriority() templ.Component {
	root := config.Provider(config.Props{ID: "addon-priority-default", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "addon-style-default"}, Components: map[string]theme.Component{"Addon": {Token: theme.Token{"fontSize": 21}}}}}, space.Addon(space.AddonProps{ID: "addon-priority-root", Style: semantic.Style{"--ant-font-size": "30px"}}, antgo.Text("变量样式30px")), themeButton("addon-priority-change", "更新组件token22", config.SetToken(config.TokenTarget{Scope: "addon-priority-default", Component: "Addon", Name: "fontSize"}, 22)))
	custom := config.Provider(config.Props{ID: "addon-priority-custom", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("BrandAddon"), Key: "addon-style-custom"}, Components: map[string]theme.Component{"Addon": {Token: theme.Token{"fontSize": 21}}}}}, space.Addon(space.AddonProps{ID: "addon-priority-brand", Style: semantic.Style{"--brand-addon-font-size": "30px"}}, antgo.Text("自定义前缀变量30px")), themeButton("addon-priority-brand-change", "更新品牌token22", config.SetToken(config.TokenTarget{Scope: "addon-priority-custom", Component: "Addon", Name: "fontSize"}, 22)))
	return antgo.Group(root, custom)
}
