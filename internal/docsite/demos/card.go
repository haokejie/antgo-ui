package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
)

func CardRegion(mode string) templ.Component {
	if mode == "empty" {
		return antgo.Text("卡片已卸载")
	}
	p := card.Props{ID: "card-region-kept", Key: key.String("kept"), Title: content.Text("本地草稿"), Size: card.Medium, Loading: mode == "loading"}
	if mode == "small" {
		p.Size = card.Small
	}
	if mode == "bad" {
		p.Style = semantic.Style{"color": "red;display:none"}
	}
	child := input.New(input.Props{ID: "card-region-input", Key: key.String("draft"), DefaultValue: option.Some("卡片中的草稿"), Attrs: templ.Attributes{"aria-label": "卡片草稿"}})
	if mode == "grid" {
		return card.New(p, card.Grid(card.GridProps{ID: "card-region-grid", Key: key.String("grid")}, child))
	}
	return card.New(p, child)
}
func Cards(region event.Binding[input.Change]) []Scenario {
	grids := []templ.Component{}
	for i := 0; i < 6; i++ {
		grids = append(grids, card.Grid(card.GridProps{Hoverable: option.Some(i != 1)}, antgo.Text([]string{"第一项", "无悬浮效果", "第三项", "第四项", "第五项", "第六项"}[i])))
	}
	themeCard := card.New(card.Props{ID: "card-theme-item", Title: content.Text("主题卡片"), Extra: content.Text("即时更新")}, card.Meta(card.MetaProps{Avatar: content.View(avatar.New(avatar.Props{Body: content.Text("AG")})), Title: content.Text("设计与开发"), Description: content.Text("普通 Go 内容复用公共组件，主题切换保留输入。")}), input.New(input.Props{ID: "card-theme-input", DefaultValue: option.Some("主题切换保留草稿"), Attrs: templ.Attributes{"aria-label": "主题卡片草稿"}}))
	return []Scenario{
		{ID: "card-basic-demo", Title: "基础卡片", Content: card.New(card.Props{ID: "card-basic", Title: content.Text("项目概览"), Extra: content.View(button.New(button.Props{Type: button.Link}, antgo.Text("详情")))}, antgo.Text("将相关内容集中展示，按当前主题呈现标题、额外操作与正文。"))},
		{ID: "card-size-demo", Title: "尺寸与变体", Content: antgo.Group(card.New(card.Props{ID: "card-small", Title: content.Text("小号卡片"), Size: card.Small, Body: content.Text("紧凑的正文区域")}), card.New(card.Props{ID: "card-borderless", Title: content.Text("无边框卡片"), Variant: card.Borderless, Body: content.Text("在背景上划分内容")}), card.New(card.Props{ID: "card-inner", Title: content.Text("内部卡片"), Type: card.Inner, Body: content.Text("适用于嵌套的内容层级")}))},
		{ID: "card-meta-demo", Title: "封面、描述和操作", Content: card.New(card.Props{ID: "card-meta-card", Hoverable: true, Cover: content.View(cardCover()), Actions: []content.Node{content.View(button.New(button.Props{ID: "card-action", OnClick: event.Do[button.Click](config.SetTheme("card-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}}))}, antgo.Text("暗色主题"))), content.Text("分享"), content.Text("更多")}}, card.Meta(card.MetaProps{ID: "card-meta", Avatar: content.View(avatar.New(avatar.Props{Body: content.Text("AG")})), Title: content.Text("AntGo UI"), Description: content.Text("使用 Go 与 templ 构建界面")}))},
		{ID: "card-grid-demo", Title: "网格型卡片", Description: "Fragment 展开后识别直接 Grid；普通元素包装中的 Grid 不改变 contain-grid。", Content: card.New(card.Props{ID: "card-grid", Title: content.Text("内容网格")}, card.Fragment(grids...))},
		{ID: "card-loading-demo", Title: "加载占位", Description: "loading 只替换正文，标题、封面与操作区保留。", Content: card.New(card.Props{ID: "card-loading", Title: content.Text("正在加载"), Loading: true, Actions: []content.Node{content.Text("保留操作")}}, antgo.Text("加载完成的内容"))},
		{ID: "card-provider-demo", Title: "语义样式与独立默认值", Content: config.Provider(config.Props{Card: &config.CardConfig{Variant: "borderless", Config: semantic.Config{Styles: semantic.Styles{"title": {"font-weight": "600"}}}}, CardMeta: &semantic.Config{Styles: semantic.Styles{"description": {"color": "#1677ff"}}}}, card.New(card.Props{ID: "card-provider", Title: content.Text("Provider Card")}, card.Meta(card.MetaProps{Title: content.Text("独立 CardMeta 配置"), Description: content.Text("Card 与 Meta 分别继承各自语义默认对象")})))},
		{ID: "card-theme-demo", Title: "动态主题", Content: config.Provider(config.Props{ID: "card-theme", Theme: &theme.Config{}}, antgo.Group(button.New(button.Props{ID: "card-set-dark", OnClick: event.Do[button.Click](config.SetTheme("card-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}}))}, antgo.Text("暗色")), button.New(button.Props{ID: "card-set-compact", OnClick: event.Do[button.Click](config.SetTheme("card-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}}))}, antgo.Text("暗色与紧凑")), button.New(button.Props{ID: "card-set-token", OnClick: event.Do[button.Click](config.SetTheme("card-theme", theme.Config{Components: map[string]theme.Component{"Card": {Token: theme.Token{"headerBg": "#eef6ff", "bodyPadding": 32, "headerHeight": "5em"}}}}))}, antgo.Text("自定义 token")), themeCard))},
		{ID: "card-region-demo", Title: "Region 与子内容寿命", Content: antgo.Group(input.New(input.Props{ID: "card-region-mode", OnChange: region, Attrs: templ.Attributes{"aria-label": "卡片区域模式"}}), antgo.Region("card-region-target", CardRegion("initial")))},
	}
}
