package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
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

func badgeBox(label string) templ.Component {
	return element.HTML("span")(templ.Attributes{"class": "demo-badge-box"}, antgo.Text(label))
}
func BadgeRegion(mode string) templ.Component {
	p := badge.Props{ID: "badge-region-kept", Key: key.String("kept"), Count: content.Number(9)}
	if mode == "zero" {
		p.Count = content.Number(0)
	}
	if mode == "custom" {
		p.Count = content.Node{}
		p.RenderCount = func(attrs templ.Attributes, _ templ.Component) templ.Component {
			return element.HTML("em")(attrs, input.New(input.Props{ID: "badge-region-custom-draft", Key: key.String("draft"), DefaultValue: option.Some("计数草稿")}))
		}
		p.CountStyle = semantic.Style{"width": "180px", "height": "32px"}
	}
	return badge.New(p, input.New(input.Props{ID: "badge-region-draft", Key: key.String("draft"), DefaultValue: option.Some("区域草稿")}))
}
func Badges(region event.Binding[input.Change]) []Scenario {
	count := state.New("badge-count", ptrBadge(9))
	dot := state.New("badge-dot", false)
	showZero := state.New("badge-zero", false)
	set := func(id, label string, v *float64) templ.Component {
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](state.Set(count, v))}, antgo.Text(label))
	}
	return []Scenario{
		{ID: "badge-count-demo", Title: "动态计数", Description: "整数按右侧数位滚动；零值、圆点和空值各自保留原生显示规则。", Content: spinList(badge.New(badge.Props{ID: "badge-live", BindCount: badge.Bind(state.Bind(count)), BindDot: state.Bind(dot), BindShowZero: state.Bind(showZero)}, badgeBox("消息")), set("badge-count-up", "10", ptrBadge(10)), set("badge-count-down", "9", ptrBadge(9)), set("badge-count-nineteen", "19", ptrBadge(19)), set("badge-count-eighteen", "18", ptrBadge(18)), set("badge-count-zero", "0", ptrBadge(0)), set("badge-count-clear", "清空", nil), button.New(button.Props{ID: "badge-dot-toggle", OnClick: event.Do[button.Click](state.Toggle(dot))}, antgo.Text("圆点")), button.New(button.Props{ID: "badge-zero-toggle", OnClick: event.Do[button.Click](state.Toggle(showZero))}, antgo.Text("显示零")))},
		{ID: "badge-basic-demo", Title: "尺寸与上限", Content: spinList(badge.New(badge.Props{Count: content.Number(100)}, badgeBox("默认")), badge.New(badge.Props{Count: content.Number(12), Size: badge.Small}, badgeBox("小号")), badge.New(badge.Props{Count: content.Number(1000), OverflowCount: option.Some(float64(999))}, badgeBox("自定义上限")), badge.New(badge.Props{Dot: option.Some(true)}, badgeBox("未读")))},
		{ID: "badge-status-demo", Title: "状态与颜色", Content: spinList(badge.New(badge.Props{Status: option.Some(badge.Success), Text: content.Text("已完成")}), badge.New(badge.Props{Status: option.Some(badge.Processing), Text: content.Text("处理中")}), badge.New(badge.Props{Status: option.Some(badge.Error), Text: content.Text("失败")}), badge.New(badge.Props{Color: option.Some("#6750a4"), Text: content.Text("自定义颜色")}))},
		{ID: "badge-ribbon-demo", Title: "Ribbon 缎带", Description: "缎带和徽标共享 Badge 主题 token；Ref 指向包装层。", Wide: true, Content: spinList(badge.Ribbon(badge.RibbonProps{ID: "ribbon-live", Text: content.Text("推荐")}, spinCard("AntGo UI · 默认缎带")), badge.Ribbon(badge.RibbonProps{Text: content.Text("新品"), Placement: badge.Start, Color: option.Some("purple")}, spinCard("起始侧缎带")), config.Provider(config.Props{Direction: config.RTL}, badge.Ribbon(badge.RibbonProps{Text: content.Text("RTL"), Color: option.Some("green")}, spinCard("从右向左"))))},
		{ID: "badge-custom-demo", Title: "自定义计数根", Description: "RenderCount 接收原生根属性，CountStyle 保留原元素样式优先级。多段计数通过 element.Fragment 归为同一组，内容只渲染一次。", Content: spinList(badge.New(badge.Props{ID: "badge-custom", CountStyle: semantic.Style{"color": "var(--ant-color-primary)", "font-size": "24px"}, RenderCount: func(attrs templ.Attributes, _ templ.Component) templ.Component {
			return element.HTML("em")(attrs, antgo.Text("★"))
		}}, badgeBox("收藏")), badge.New(badge.Props{ID: "badge-fragment", RenderCount: element.Fragment(element.HTML("strong")(nil, antgo.Text("3")), element.HTML("span")(nil, antgo.Text(" 条新消息")))}, badgeBox("提醒")))},
		{ID: "badge-provider-demo", Title: "Provider 与语义部位", Content: config.Provider(config.Props{Badge: &semantic.Config{Class: "badge-provider-class", Styles: semantic.Styles{"indicator": {"font-weight": "700"}}}}, spinList(badge.New(badge.Props{ID: "badge-provider", Count: content.Number(3)}, badgeBox("继承")), config.Provider(config.Props{Badge: &semantic.Config{}}, badge.New(badge.Props{ID: "badge-provider-clear", Count: content.Number(3)}, badgeBox("清空配置")))))},
		{ID: "badge-region-demo", Title: "Region 与草稿", Description: "输入 same / reset / zero / custom，检查新配置、计数显示及正文草稿。", Wide: true, Content: spinList(input.New(input.Props{ID: "badge-region-replace", OnChange: region, Attrs: templ.Attributes{"aria-label": "Badge 区域模式"}}), antgo.Region("badge-region", BadgeRegion("same")))},
		{ID: "badge-theme-demo", Title: "动态主题", Wide: true, Content: config.Provider(config.Props{ID: "badge-theme-scope", Theme: &theme.Config{}}, themePanel("badge-theme-panel", "Badge · 主题", themeButton("badge-theme-default", "默认", config.SetTheme("badge-theme-scope", theme.Config{})), themeButton("badge-theme-dark", "暗色", config.SetTheme("badge-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("badge-theme-compact", "紧凑", config.SetTheme("badge-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})), themeButton("badge-theme-token", "组件 token", config.SetTheme("badge-theme-scope", theme.Config{Components: map[string]theme.Component{"Badge": {Token: theme.Token{"indicatorHeight": 28, "dotSize": 10}}}})), badge.New(badge.Props{ID: "badge-theme-root", Count: content.Number(18)}, badgeBox("主题"))))},
	}
}

func ptrBadge(n float64) *float64 { return &n }
