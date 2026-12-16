package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/anchor"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

const AnchorExample = `anchor.New(anchor.Props{
    Affix: false,
    Target: container.Element("article-scroll"),
    TargetOffset: option.Some(12.0),
    Items: []anchor.Item{
        {Key: key.String("intro"), Href: "#intro", Title: "介绍"},
        {Key: key.String("usage"), Href: "#usage", Title: "使用方法"},
    },
})`

func anchorNormalTargets(prefix string) templ.Component {
	titles := []string{"介绍", "安装", "使用方法"}
	nodes := make([]templ.Component, len(titles))
	for i, title := range titles {
		nodes[i] = element.New("section", element.Props{ID: prefix + "-" + []string{"intro", "install", "usage"}[i], Class: "anchor-demo-section"},
			element.New("h3", element.Props{}, antgo.Text(title)),
			antgo.Text("点击目录定位到本节；滚动内容时，当前目录会随之变化。"))
	}
	return element.New("div", element.Props{ID: prefix + "-scroll", Class: "anchor-demo-scroll"}, nodes...)
}

func anchorNormalItems(prefix string) []anchor.Item {
	return []anchor.Item{
		{Key: key.String("intro"), Href: "#" + prefix + "-intro", Title: "介绍"},
		{Key: key.String("install"), Href: "#" + prefix + "-install", Title: "安装"},
		{Key: key.String("usage"), Href: "#" + prefix + "-usage", Title: "使用方法", TargetOffset: option.Some(24.0)},
	}
}

func AnchorScenarios() []Scenario {
	vertical := anchor.New(anchor.Props{ID: "anchor-normal-vertical", Affix: false, ShowInkInFixed: true, Target: container.Element("anchor-normal-v-scroll"), TargetOffset: option.Some(12.0), Items: anchorNormalItems("anchor-normal-v")})
	horizontal := anchor.New(anchor.Props{ID: "anchor-normal-horizontal", Affix: false, Direction: anchor.Horizontal, Target: container.Element("anchor-normal-h-scroll"), Items: anchorNormalItems("anchor-normal-h")})
	legacy := anchor.New(anchor.Props{ID: "anchor-normal-legacy", Affix: false, ShowInkInFixed: true, Target: container.Element("anchor-normal-l-scroll"), Style: semantic.Style{"min-width": "130px"}},
		anchor.Link(anchor.LinkProps{ID: "anchor-normal-legacy-intro", Href: "#anchor-normal-l-intro", Title: element.New("span", element.Props{}, antgo.Text("Go 内容标题"))}),
		anchor.Link(anchor.LinkProps{ID: "anchor-normal-legacy-install", Href: "#anchor-normal-l-install", Title: "安装"},
			anchor.Link(anchor.LinkProps{ID: "anchor-normal-legacy-usage", Href: "#anchor-normal-l-usage", Title: "使用方法"})))
	return []Scenario{
		{ID: "anchor-vertical", Title: "纵向目录", Description: "在指定容器中平滑定位，支持每个链接独立的滚动偏移。", Wide: true, Content: element.New("div", element.Props{Class: "anchor-demo-layout"}, vertical, anchorNormalTargets("anchor-normal-v"))},
		{ID: "anchor-horizontal", Title: "横向目录", Description: "横向导航适合紧凑的章节切换。", Wide: true, Content: element.New("div", element.Props{Class: "anchor-demo-horizontal"}, horizontal, anchorNormalTargets("anchor-normal-h"))},
		{ID: "anchor-legacy", Title: "子项与 Go 标题", Description: "Link 支持嵌套子项，标题也可使用真实 Go / templ 内容。", Wide: true, Content: element.New("div", element.Props{Class: "anchor-demo-layout"}, legacy, anchorNormalTargets("anchor-normal-l"))},
	}
}
