package demos

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

func popoverTrigger(id, label string, p popover.Props) templ.Component {
	p.ID = id
	p.RenderTrigger = element.HTML("button")
	p.TriggerClass = "demo-popup-trigger demo-popover-trigger"
	p.TriggerAttrs = templ.Attributes{"type": "button"}
	return popover.New(p, antgo.Text(label))
}
func popoverRow(nodes ...templ.Component) templ.Component {
	return element.HTML("div")(templ.Attributes{"class": "demo-popover-row"}, antgo.Group(nodes...))
}
func PopoverRegion(mode string) templ.Component {
	if mode == "empty" {
		return antgo.Text("卡片区域已卸载")
	}
	p := popover.Props{ID: "popover-region-kept", Key: key.String("kept"), Trigger: []string{"click"}, Title: content.Text("区域卡片 · " + mode), Content: content.View(input.New(input.Props{ID: "popover-region-child", Key: key.String("draft"), DefaultValue: option.Some("卡片草稿"), Attrs: templ.Attributes{"aria-label": "Popover 区域草稿"}}))}
	if mode == "no-title" {
		p.Title = content.Null()
	}
	if mode == "no-content" {
		p.Content = content.Null()
	}
	if mode == "bad" {
		p.Styles = semantic.Styles{"container": {"background": "red;display:none"}}
	}
	if mode == "destroy" {
		p.DestroyOnHidden = option.Some(true)
	}
	node := popoverTrigger(p.ID, "区域操作", p)
	if mode == "late" {
		return antgo.Group(node, templ.ComponentFunc(func(context.Context, io.Writer) error { return errors.New("popover demo late failure") }))
	}
	return node
}
func Popovers(region event.Binding[input.Change]) []Scenario {
	open := state.New("popover-open", false)
	title := state.New("popover-title-text", "当前任务")
	body := state.New("popover-body-text", "内容与标题可独立更新。")
	emptyOpen := state.New("popover-empty-open", true)
	emptyTitle := state.New("popover-empty-title", "")
	placements := []templ.Component{}
	for _, position := range []popover.Placement{popover.TopLeft, popover.Top, popover.TopRight, popover.LeftTop, popover.Left, popover.LeftBottom, popover.RightTop, popover.Right, popover.RightBottom, popover.BottomLeft, popover.Bottom, popover.BottomRight} {
		placements = append(placements, popoverTrigger("popover-placement-"+string(position), string(position), popover.Props{Placement: position, Title: content.Text("位置 " + string(position)), Content: content.Text("箭头与卡片自动定位。")}))
	}
	return []Scenario{
		{ID: "popover-basic-demo", Title: "标题与内容", Description: "卡片可放说明、链接、按钮和普通 Go / templ 内容。", Content: popoverRow(popoverTrigger("popover-basic", "查看详情", popover.Props{Title: content.Text("项目进度"), Content: content.Text("当前任务已进入验证阶段。")}), popoverTrigger("popover-content-only", "仅正文", popover.Props{Content: content.Text("没有标题的卡片。")}), popoverTrigger("popover-title-only", "仅标题", popover.Props{Title: content.Text("只有标题。")}))},
		{ID: "popover-trigger-demo", Title: "触发方式", Description: "hover、focus、click 和 contextMenu，可组合多个触发事件。", Content: popoverRow(popoverTrigger("popover-hover", "悬停", popover.Props{Content: content.Text("悬停卡片")}), popoverTrigger("popover-focus", "聚焦", popover.Props{Trigger: []string{"focus"}, Content: content.Text("Tab 聚焦可打开")}), popoverTrigger("popover-click", "点击", popover.Props{Trigger: []string{"click"}, Content: content.Text("点击外部可关闭")}), popoverTrigger("popover-context", "右键", popover.Props{Trigger: []string{"contextMenu"}, Content: content.Text("在鼠标位置打开")}))},
		{ID: "popover-controlled-demo", Title: "本地模型与操作内容", Description: "卡片与内部关闭按钮读取同一模型；交互控件在第一次打开时挂载。", Content: popoverRow(button.New(button.Props{ID: "popover-controlled-toggle", OnClick: event.Do[button.Click](state.Toggle(open))}, antgo.Text("切换模型")), popoverTrigger("popover-controlled", "打开操作卡片", popover.Props{Trigger: []string{"click"}, Bind: state.Bind(open), Title: content.Text("编辑说明"), Content: content.View(popoverRow(input.New(input.Props{ID: "popover-managed-child", DefaultValue: option.Some("卡片里的草稿"), Attrs: templ.Attributes{"aria-label": "操作卡片草稿"}}), button.New(button.Props{ID: "popover-close", OnClick: event.Do[button.Click](state.Set(open, false))}, antgo.Text("完成并关闭"))))}))},
		{ID: "popover-placement-demo", Title: "十二种位置", Description: "靠近边缘时按原生规则自动翻转或平移。", Wide: true, Content: popoverRow(placements...)},
		{ID: "popover-arrow-demo", Title: "箭头与颜色", Description: "支持隐藏箭头、指向目标中心和预设或自定义背景色。", Content: popoverRow(popoverTrigger("popover-no-arrow", "无箭头", popover.Props{Arrow: option.Some(false), Title: content.Text("无箭头"), Content: content.Text("正文仍保持边距")}), popoverTrigger("popover-center", "指向中心", popover.Props{PointAtCenter: option.Some(true), Placement: popover.TopLeft, Content: content.Text("指向目标中心")}), popoverTrigger("popover-preset", "预设颜色", popover.Props{Color: option.Some("cyan"), Content: content.Text("cyan 卡片")}), popoverTrigger("popover-custom", "自定义颜色", popover.Props{Color: option.Some("#e6f4ff"), Content: content.Text("自定义浅色背景")}))},
		{ID: "popover-bind-demo", Title: "标题与正文模型", Description: "两段本地字符串分别更新；任意 Go 内容通过真实 Region 重渲染。", Content: popoverRow(input.New(input.Props{ID: "popover-title-editor", Bind: state.Bind(title), Attrs: templ.Attributes{"aria-label": "Popover 标题"}}), input.New(input.Props{ID: "popover-content-editor", Bind: state.Bind(body), Attrs: templ.Attributes{"aria-label": "Popover 正文"}}), popoverTrigger("popover-bound-slots", "查看动态卡片", popover.Props{Trigger: []string{"click"}, BindTitle: state.Bind(title), BindContent: state.Bind(body)}), popoverTrigger("popover-bound-static", "标题模型与静态控件", popover.Props{Trigger: []string{"click"}, BindTitle: state.Bind(title), Content: content.View(input.New(input.Props{ID: "popover-static-child", DefaultValue: option.Some("静态草稿"), Attrs: templ.Attributes{"aria-label": "静态槽草稿"}}))}))},
		{ID: "popover-empty-demo", Title: "空内容与打开状态", Description: "显式打开的空卡片保留空容器；补充标题后直接显示，空内容时触发器不改变打开模型。", Content: popoverRow(input.New(input.Props{ID: "popover-empty-editor", Bind: state.Bind(emptyTitle), Attrs: templ.Attributes{"aria-label": "空卡片标题"}}), popoverTrigger("popover-empty-bridge", "空卡片控制", popover.Props{Bind: state.Bind(emptyOpen), BindTitle: state.Bind(emptyTitle), Trigger: []string{"click"}}))},
		{ID: "popover-provider-demo", Title: "独立配置与语义部位", Description: "root / container / arrow / title / content。Tooltip 的专属默认不进入 Popover；空 Popover 对象整体替换。", Content: config.Provider(config.Props{Tooltip: &config.TooltipConfig{Config: semantic.Config{Class: "tooltip-unrelated", Style: semantic.Style{"padding": "30px"}}, Arrow: option.Some(false), Trigger: []string{"click"}}, Popover: &config.PopoverConfig{Config: semantic.Config{Class: "popover-provider-class", Styles: semantic.Styles{"title": {"color": "#531dab"}, "container": {"border": "1px solid #d3adf7"}}}, Trigger: []string{"click"}}}, popoverRow(popoverTrigger("popover-provider", "继承卡片配置", popover.Props{Title: content.Text("独立 Provider"), Content: content.Text("Tooltip defaults 不参与")}), config.Provider(config.Props{Popover: &config.PopoverConfig{}}, popoverTrigger("popover-provider-clear", "重置卡片配置", popover.Props{Title: content.Text("配置已清除"), Content: content.Text("默认悬停卡片")}))))},
		{ID: "popover-region-demo", Title: "真实 Go 内容与 Region", Description: "输入 same / reset / no-title / no-content / destroy / bad / late / empty；同身份保留打开状态和草稿，失败不提交。", Wide: true, Content: popoverRow(input.New(input.Props{ID: "popover-region-editor", OnChange: region, Attrs: templ.Attributes{"aria-label": "Popover 区域模式"}}), antgo.Region("popover-region-target", PopoverRegion("same")))},
		{ID: "popover-destroy-demo", Title: "关闭后销毁", Content: popoverRow(popoverTrigger("popover-destroy", "销毁草稿卡片", popover.Props{Trigger: []string{"click"}, DestroyOnHidden: option.Some(true), Title: content.Text("关闭后重新开始"), Content: content.View(input.New(input.Props{ID: "popover-destroy-child", DefaultValue: option.Some("初始草稿"), Attrs: templ.Attributes{"aria-label": "销毁卡片草稿"}}))}))},
		{ID: "popover-align-demo", Title: "主动重新定位", Content: popoverRow(popoverTrigger("popover-align-card", "Ref 定位", popover.Props{Ref: popover.NewRef("popover-align-card"), Open: option.Some(true), Trigger: []string{"click"}, Content: content.Text("仅位置改变后主动重测")}), button.New(button.Props{ID: "popover-force-align", OnClick: event.Do[button.Click](popover.NewRef("popover-align-card").ForceAlign())}, antgo.Text("重新定位")))},
		{ID: "popover-panel-demo", Title: "静态检查面板", Description: "Panel 对应固定上游的内部调试面板，不替代交互 Popover。", Content: popover.Panel(popover.PanelProps{Props: popover.Props{ID: "popover-static-panel", Title: content.Text("静态面板"), Content: content.Text("用于主题和结构检查。"), Style: semantic.Style{"max-width": "100%"}}})},
		{ID: "popover-unique-demo", Title: "共享提示分组中的卡片", Description: "Popover 默认保持独立。Unique 为显式互操作扩展，借用同一个共享浮层管理。", Content: tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "popover-unique-owner"}, popoverRow(popoverTrigger("popover-independent", "独立卡片", popover.Props{Title: content.Text("默认独立"), Content: content.Text("不接管共享 Tooltip")}), popoverTrigger("popover-shared", "共享卡片", popover.Props{Unique: option.Some(true), Title: content.Text("显式共享"), Content: content.Text("同一分组的展示请求")}), tooltip.New(tooltip.Props{ID: "popover-sibling-tooltip", Title: content.Text("共享 Tooltip"), RenderTrigger: element.HTML("button"), TriggerClass: "demo-popup-trigger demo-popover-trigger", TriggerAttrs: templ.Attributes{"type": "button"}}, antgo.Text("共享提示"))))},
		{ID: "popover-theme-demo", Title: "动态主题", Description: "默认、暗色、紧凑、线框与组件 token；作用于当前卡片区域。", Wide: true, Content: config.Provider(config.Props{ID: "popover-theme-scope", Theme: &theme.Config{}}, themePanel("popover-theme-panel", "Popover · 主题", themeButton("popover-theme-default", "默认", config.SetTheme("popover-theme-scope", theme.Config{})), themeButton("popover-theme-dark", "暗色", config.SetTheme("popover-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("popover-theme-compact", "紧凑", config.SetTheme("popover-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})), themeButton("popover-theme-wireframe", "线框", config.SetTheme("popover-theme-scope", theme.Config{Token: theme.Token{"wireframe": true}})), themeButton("popover-theme-token", "组件 token", config.SetTheme("popover-theme-scope", theme.Config{Components: map[string]theme.Component{"Popover": {Token: theme.Token{"titleMinWidth": 220, "innerPadding": 18, "titleMarginBottom": 12, "colorBgElevated": "#f9f0ff"}}}})), popoverTrigger("popover-theme-card", "查看当前主题", popover.Props{Trigger: []string{"click"}, Title: content.Text("当前主题"), Content: content.Text("卡片使用所在 Provider 的主题。")})))},
	}
}

func PopoverTokenWarnings(initial bool, prepared string) []Scenario {
	legacy := theme.Config{Components: map[string]theme.Component{"Popover": {Token: theme.Token{"width": 210, "minWidth": 190}}}}
	if prepared == "tooltip" || prepared == "popover" {
		inner := config.Provider(config.Props{ID: "popover-token-scope", Theme: &legacy}, popoverRow(
			popoverTrigger("popover-token-inner-card", "内层卡片", popover.Props{Trigger: []string{"click"}, Title: content.Text("内层标题"), Content: content.Text("延后样式与诊断"), Styles: semantic.Styles{"container": {"padding": "17px"}}}),
			popover.Panel(popover.PanelProps{Props: popover.Props{ID: "popover-token-inner-panel", Title: content.Text("内层静态面板"), Content: content.Text("实际激活时消费"), Style: semantic.Style{"padding": "3px"}}}),
		))
		var outer templ.Component = tooltip.New(tooltip.Props{ID: "popover-token-outer", Title: content.View(inner), Trigger: []string{"click"}, RenderTrigger: element.HTML("button"), TriggerAttrs: templ.Attributes{"type": "button"}, TriggerClass: "demo-popup-trigger demo-popover-trigger"}, antgo.Text("打开外层提示"))
		if prepared == "popover" {
			outer = popoverTrigger("popover-token-outer", "打开外层卡片", popover.Props{Content: content.View(inner), Trigger: []string{"click"}})
		}
		return []Scenario{{ID: "popover-token-prepared-demo", Title: "预备内容与实际消费", Description: "Go内容准备一次，内层样式与诊断延到实际激活。", Content: outer}}
	}

	current := theme.Config{}
	if initial {
		current = legacy
	}
	return []Scenario{{ID: "popover-token-warning-demo", Title: "组件 token 迁移诊断", Description: "仅开发模式按实际样式消费发布；同页面去重，生产保持静默。", Content: config.Provider(config.Props{ID: "popover-token-scope", Theme: &current, Warning: &config.WarningConfig{Strict: option.Some(false)}}, popoverRow(
		button.New(button.Props{ID: "popover-token-legacy", OnClick: event.Do[button.Click](config.SetTheme("popover-token-scope", legacy))}, antgo.Text("应用弃用 token")),
		button.New(button.Props{ID: "popover-token-clear", OnClick: event.Do[button.Click](config.SetTheme("popover-token-scope", theme.Config{}))}, antgo.Text("清除 token")),
		popoverTrigger("popover-token-card", "开发卡片", popover.Props{Trigger: []string{"click"}, Title: content.Text("组件 token"), Content: content.Text("width / minWidth → titleMinWidth")}),
		popover.Panel(popover.PanelProps{Props: popover.Props{ID: "popover-token-panel", Title: content.Text("静态面板"), Content: content.Text("同样消费 Popover 样式")}}),
	))}}
}
