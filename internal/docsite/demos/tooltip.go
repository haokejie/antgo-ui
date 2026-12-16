package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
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
)

func tooltipTrigger(p tooltip.Props, label string) templ.Component {
	p.RenderTrigger = element.HTML("button")
	p.TriggerAttrs = templ.Attributes{"type": "button"}
	p.TriggerClass = "tooltip-demo-trigger"
	return tooltip.New(p, antgo.Text(label))
}
func TooltipRegion(mode string) templ.Component {
	p := tooltip.Props{ID: "tooltip-region-kept", Key: key.String("kept"), Title: content.View(input.New(input.Props{ID: "tooltip-region-draft", Key: key.String("draft"), DefaultValue: option.Some("区域草稿")})), DefaultOpen: option.Some(true), Trigger: []string{"click"}}
	if mode == "title" {
		p.Title = content.Text("替换后的标题")
	}
	if mode == "closed" {
		p.DefaultOpen = option.Value[bool]{}
		p.Open = option.Some(false)
	}
	return tooltipTrigger(p, "区域浮层")
}
func Tooltips(region event.Binding[input.Change]) []Scenario {
	fresh := state.New("tooltip-fresh-open", false)
	live := state.New("tooltip-live-open", false)
	title := state.New("tooltip-live-title", "可编辑提示")
	cache := state.New("tooltip-cache-open", false)
	destroy := state.New("tooltip-destroy-open", false)
	toggle := func(id, label string, m state.Ref[bool]) templ.Component {
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](state.Toggle(m))}, antgo.Text(label))
	}
	return []Scenario{
		{ID: "tooltip-basic-demo", Title: "触发方式", Description: "悬停延迟 0.1 秒；点击、键盘聚焦与触摸使用各自的触发行为。Escape 关闭栈顶浮层。", Content: spinList(tooltipTrigger(tooltip.Props{ID: "tooltip-hover", Title: content.Text("悬停提示")}, "悬停"), tooltipTrigger(tooltip.Props{ID: "tooltip-click", Title: content.Text("点击提示"), Trigger: []string{"click"}}, "点击"), tooltipTrigger(tooltip.Props{ID: "tooltip-focus", Title: content.Text("聚焦提示"), Trigger: []string{"focus"}}, "键盘聚焦"))},
		{ID: "tooltip-placement-demo", Title: "十二种位置", Wide: true, Content: tooltipPlacements()},
		{ID: "tooltip-controlled-demo", Title: "受控与内容更新", Content: spinList(tooltipTrigger(tooltip.Props{ID: "tooltip-live", Trigger: []string{}, Bind: state.Bind(live), BindTitle: state.Bind(title)}, "绑定内容"), toggle("tooltip-live-toggle", "切换显示", live), tooltipTrigger(tooltip.Props{ID: "tooltip-fresh", Trigger: []string{}, Bind: state.Bind(fresh), BindTitle: state.Bind(title), Fresh: option.Some(true)}, "Fresh内容"), toggle("tooltip-fresh-toggle", "Fresh开关", fresh), input.New(input.Props{ID: "tooltip-title-editor", Bind: state.Bind(title), Attrs: templ.Attributes{"aria-label": "提示内容"}}))},
		{ID: "tooltip-cache-demo", Title: "保留与销毁内容", Description: "默认隐藏时保留输入草稿；destroyOnHidden 在离场后销毁，重新打开使用初值。", Wide: true, Content: spinList(tooltipTrigger(tooltip.Props{ID: "tooltip-cache", Trigger: []string{}, Bind: state.Bind(cache), Title: content.View(input.New(input.Props{ID: "tooltip-cache-draft", DefaultValue: option.Some("保留草稿")}))}, "保留内容"), toggle("tooltip-cache-toggle", "保留浮层开关", cache), tooltipTrigger(tooltip.Props{ID: "tooltip-destroy", Trigger: []string{}, Bind: state.Bind(destroy), DestroyOnHidden: option.Some(true), Title: content.View(input.New(input.Props{ID: "tooltip-destroy-draft", DefaultValue: option.Some("重新准备")}))}, "销毁内容"), toggle("tooltip-destroy-toggle", "销毁浮层开关", destroy))},
		{ID: "tooltip-container-demo", Title: "容器与主动定位", Wide: true, Content: spinList(element.HTML("div")(templ.Attributes{"id": "tooltip-host", "class": "tooltip-demo-host"}, tooltipTrigger(tooltip.Props{ID: "tooltip-container", PopupContainer: "tooltip-host", Title: content.Text("容器内提示"), Trigger: []string{"hover", "click"}}, "局部容器")), tooltipTrigger(tooltip.Props{ID: "tooltip-force", Open: option.Some(true), Ref: tooltip.NewRef("tooltip-force"), Title: content.Text("重新测量位置"), Trigger: []string{"click"}}, "Ref 定位"), button.New(button.Props{ID: "tooltip-force-align", OnClick: event.Do[button.Click](tooltip.NewRef("tooltip-force").ForceAlign())}, antgo.Text("重新定位")))},
		{ID: "tooltip-unique-demo", Title: "UniqueProvider", Description: "同一组内的提示共享显示所有权。", Content: tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "tooltip-unique"}, spinList(tooltipTrigger(tooltip.Props{ID: "tooltip-unique-a", Color: option.Some("#ffffff"), ClassNames: semantic.ClassNames{"container": "container-a"}, Styles: semantic.Styles{"container": {"font-weight": "700", "border": "3px solid red", "border-radius": "13px"}}, Title: content.Text("第一个提示"), Trigger: []string{"click"}}, "第一个"), tooltipTrigger(tooltip.Props{ID: "tooltip-unique-b", Color: option.Some("#123456"), ClassNames: semantic.ClassNames{"container": "container-b"}, Styles: semantic.Styles{"container": {"font-weight": "400", "border": "4px solid cyan", "border-radius": "9px"}}, Title: content.Text("第二个提示"), Trigger: []string{"click"}}, "第二个")))},
		{ID: "tooltip-color-demo", Title: "颜色与语义", Content: spinList(tooltipTrigger(tooltip.Props{Title: content.Text("预设配色"), Color: option.Some("blue")}, "蓝色"), tooltipTrigger(tooltip.Props{Title: content.Text("浅背景自动深色文字"), Color: option.Some("#fadb14")}, "自定义色"), config.Provider(config.Props{Tooltip: &config.TooltipConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"root": "tooltip-provider"}, Styles: semantic.Styles{"container": {"font-weight": "700"}}}}}, tooltipTrigger(tooltip.Props{Title: content.Text("Provider 语义配置")}, "Provider")))},
		{ID: "tooltip-region-demo", Title: "Region 生命周期", Description: "输入 same / reset / title / closed，检查浮层与内部草稿随区域替换。", Wide: true, Content: spinList(input.New(input.Props{ID: "tooltip-region-replace", OnChange: region, Attrs: templ.Attributes{"aria-label": "Tooltip 区域模式"}}), antgo.Region("tooltip-region", TooltipRegion("same")))},
		{ID: "tooltip-theme-demo", Title: "动态主题", Wide: true, Content: config.Provider(config.Props{ID: "tooltip-theme-scope", Theme: &theme.Config{}}, themePanel("tooltip-theme-panel", "Tooltip · 主题", themeButton("tooltip-theme-default", "默认", config.SetTheme("tooltip-theme-scope", theme.Config{})), themeButton("tooltip-theme-dark", "暗色", config.SetTheme("tooltip-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("tooltip-theme-compact", "紧凑", config.SetTheme("tooltip-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})), themeButton("tooltip-theme-token", "组件 token", config.SetTheme("tooltip-theme-scope", theme.Config{Components: map[string]theme.Component{"Tooltip": {Token: theme.Token{"maxWidth": 180, "colorBgSpotlight": "#6750a4", "fontSize": 18}}}})), tooltipTrigger(tooltip.Props{ID: "tooltip-theme-root", Title: content.Text("主题保留到浮层容器"), Trigger: []string{"hover", "click"}}, "主题提示")))},
	}
}
func tooltipPlacements() templ.Component {
	var nodes []templ.Component
	for _, p := range []tooltip.Placement{tooltip.TopLeft, tooltip.Top, tooltip.TopRight, tooltip.LeftTop, tooltip.RightTop, tooltip.Left, tooltip.Right, tooltip.LeftBottom, tooltip.RightBottom, tooltip.BottomLeft, tooltip.Bottom, tooltip.BottomRight} {
		nodes = append(nodes, tooltipTrigger(tooltip.Props{ID: "tooltip-placement-" + string(p), Placement: p, Title: content.Text(string(p))}, string(p)))
	}
	return spinList(nodes...)
}
