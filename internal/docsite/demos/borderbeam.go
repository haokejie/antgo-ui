package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/borderbeam"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

const BorderBeamExample = `borderbeam.New(borderbeam.Props{
    Count: option.Some(3.0),
    Duration: option.Some(8.0),
    Color: "#1677ff",
}, card.New(card.Props{
    Title: content.Text("边框光束"),
    Style: semantic.Style{"position": "relative"},
}, antgo.Text("真实的 Go 内容")))`

func borderBeamNormalHost(id, title string, children ...templ.Component) templ.Component {
	nodes := []templ.Component{element.HTML("p")(nil, antgo.Text(title))}
	nodes = append(nodes, children...)
	return element.New("div", element.Props{ID: id, Style: semantic.Style{"position": "relative", "width": "100%", "max-width": "280px", "min-height": "140px", "border": "1px solid #d9d9d9", "border-radius": "12px", "padding": "20px"}}, nodes...)
}

func BorderBeamScenarios() []Scenario {
	return []Scenario{
		{ID: "borderbeam-basic", Title: "基本使用", Description: "在已有的 HTML 容器上增加边框光束，容器内容可以正常操作。", Content: borderbeam.New(borderbeam.Props{ID: "borderbeam-normal-owner"}, borderBeamNormalHost("borderbeam-normal-host", "边框光束", input.New(input.Props{ID: "borderbeam-normal-input", DefaultValue: option.Some("可以编辑内容")})))},
		{ID: "borderbeam-gradient", Title: "渐变与多束光", Description: "设置渐变颜色、光束数量和一圈动画的时长。", Content: borderbeam.New(borderbeam.Props{ID: "borderbeam-normal-gradient", Count: option.Some(3.0), Duration: option.Some(8.0), Color: borderbeam.Gradient{{Color: "#1677ff", Percent: 0}, {Color: "#36cfc9", Percent: 50}, {Color: "#95de64", Percent: 100}}}, borderBeamNormalHost("borderbeam-normal-gradient-host", "三束渐变光"))},
		{ID: "borderbeam-card", Title: "装饰卡片", Description: "直接装饰现有 Card，保留真实组件和内容。", Content: borderbeam.New(borderbeam.Props{ID: "borderbeam-normal-card"}, card.New(card.Props{ID: "borderbeam-normal-card-host", Title: content.Text("项目动态"), Style: semantic.Style{"position": "relative", "width": "100%", "max-width": "280px"}}, antgo.Text("光束沿卡片边框移动。")))},
	}
}
