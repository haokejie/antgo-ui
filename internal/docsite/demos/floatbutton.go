package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/floatbutton"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

const FloatButtonExample = `floatbutton.Group(floatbutton.GroupProps{
    Props: floatbutton.Props{Type: floatbutton.Primary},
    Trigger: floatbutton.ClickTrigger,
},
    floatbutton.New(floatbutton.Props{Tooltip: "帮助"}),
    floatbutton.New(floatbutton.Props{Tooltip: "反馈"}),
)`

func floatButtonPreview(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"height": "220px", "width": "100%", "position": "relative", "display": "flex", "align-items": "center", "gap": "16px"}}, children...)
}

func FloatButtonScenarios() []Scenario {
	inline := semantic.Style{"position": "relative", "inset": "auto"}
	group := semantic.Style{"position": "absolute", "inset": "auto", "right": "24px", "bottom": "16px"}
	scrollID := "float-normal-scroll"
	rows := []templ.Component{}
	for range 12 {
		rows = append(rows, element.HTML("p")(nil, antgo.Text("向下滚动查看返回顶部按钮。")))
	}
	scroll := element.New("div", element.Props{ID: scrollID, Style: semantic.Style{"height": "200px", "width": "100%", "overflow-y": "auto", "padding": "12px", "border": "1px solid #f0f0f0"}}, rows...)
	return []Scenario{
		{ID: "float-buttons", Title: "基础悬浮按钮", Description: "提供便捷的辅助操作，悬停可查看提示。", Wide: true, Content: floatButtonPreview(floatbutton.New(floatbutton.Props{ID: "float-normal-default", Tooltip: "帮助", Style: inline}), floatbutton.New(floatbutton.Props{ID: "float-normal-primary", Type: floatbutton.Primary, Tooltip: "反馈", Style: inline}))},
		{ID: "float-square", Title: "方形与文字", Description: "短文字可以配合方形按钮使用。", Wide: true, Content: floatButtonPreview(floatbutton.New(floatbutton.Props{ID: "float-normal-square", Shape: floatbutton.Square, Content: content.Text("反馈"), Icon: content.View(icons.QuestionCircleOutlined()), Style: inline}))},
		{ID: "float-menu", Title: "点击展开", Description: "点击主按钮展开或收起操作菜单。", Wide: true, Content: floatButtonPreview(floatbutton.Group(floatbutton.GroupProps{Props: floatbutton.Props{ID: "float-normal-menu", Type: floatbutton.Primary, Style: group}, Trigger: floatbutton.ClickTrigger}, floatbutton.New(floatbutton.Props{Tooltip: "帮助"}), floatbutton.New(floatbutton.Props{Tooltip: "反馈"})))},
		{ID: "float-group", Title: "方形按钮组", Description: "将关联操作排列在同一组内。", Wide: true, Content: floatButtonPreview(floatbutton.Group(floatbutton.GroupProps{Props: floatbutton.Props{ID: "float-normal-group", Shape: floatbutton.Square, Style: group}}, floatbutton.New(floatbutton.Props{Content: content.Text("分享")}), floatbutton.New(floatbutton.Props{Content: content.Text("下载")})))},
		{ID: "float-backtop", Title: "返回顶部", Description: "滚动下方内容，点击按钮回到容器顶部。", Wide: true, Content: floatButtonPreview(scroll, floatbutton.BackTop(floatbutton.BackTopProps{Props: floatbutton.Props{ID: "float-normal-backtop", Style: group, Tooltip: "返回顶部"}, Target: container.Element(scrollID), VisibilityHeight: option.Some(50.0), ShowProgress: true}))},
	}
}
