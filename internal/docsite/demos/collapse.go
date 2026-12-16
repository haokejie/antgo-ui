package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/collapse"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
)

const CollapseExample = `collapse.New(collapse.Props{
    DefaultActiveKey: "overview",
    Items: []collapse.Item{
        {Key: key.String("overview"),
         Label: content.Text("项目概览"),
         Body: content.Text("这里显示展开后的内容。")},
        {Key: key.String("details"),
         Label: content.Text("详细信息"),
         Body: content.Text("点击标题展开或收起。")},
    },
})`

func collapseNormalItems() []collapse.Item {
	return []collapse.Item{
		{Key: key.String("overview"), Label: content.Text("项目概览"), Body: content.Text("折叠面板将相关内容组织在一起。")},
		{Key: key.String("details"), Label: content.Text("详细信息"), Body: content.Text("点击标题或使用 Enter 键展开和收起。")},
		{Key: key.String("disabled"), Label: content.Text("暂不可用"), Body: content.Text("不可用的面板保持关闭。"), Collapsible: collapse.Disabled},
	}
}

func CollapseScenarios() []Scenario {
	return []Scenario{
		{ID: "collapse-basic", Title: "基本使用", Description: "可以同时展开多个面板。", Wide: true, Content: collapse.New(collapse.Props{ID: "collapse-normal-basic", DefaultActiveKey: "overview", Items: collapseNormalItems()})},
		{ID: "collapse-accordion", Title: "手风琴", Description: "同一时间只展开一个面板。", Wide: true, Content: collapse.New(collapse.Props{ID: "collapse-normal-accordion", Accordion: true, DefaultActiveKey: "overview", Items: collapseNormalItems()})},
		{ID: "collapse-ghost", Title: "简洁外观", Description: "使用透明背景和末尾图标。", Wide: true, Content: collapse.New(collapse.Props{ID: "collapse-normal-ghost", Ghost: true, ExpandIconPlacement: collapse.End, Items: collapseNormalItems()})},
		{ID: "collapse-content", Title: "保留真实内容", Description: "收起后重新展开，输入内容仍会保留。", Wide: true, Content: collapse.New(collapse.Props{ID: "collapse-normal-content", DefaultActiveKey: "draft", Items: []collapse.Item{{Key: key.String("draft"), Label: content.Text("编辑备注"), Body: content.View(input.New(input.Props{ID: "collapse-normal-input", DefaultValue: option.Some("可以编辑的备注")}))}}})},
		{ID: "collapse-legacy", Title: "Go / templ 子项", Description: "Panel 支持沿用子组件写法。", Wide: true, Content: collapse.New(collapse.Props{ID: "collapse-normal-legacy"}, collapse.Panel(collapse.PanelProps{Item: collapse.Item{Key: key.String("legacy")}, Header: content.Text("子组件标题")}, antgo.Text("真实的 Go / templ 子内容。")))},
	}
}
