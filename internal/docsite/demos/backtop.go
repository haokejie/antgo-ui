package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/backtop"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

const BackTopExample = `backtop.New(backtop.Props{
    Target: container.Element("scroll-content"),
    VisibilityHeight: option.Some(80.0),
    Duration: option.Some(450.0),
})`

func backTopScroll(id string) templ.Component {
	rows := []templ.Component{}
	for range 18 {
		rows = append(rows, element.HTML("p")(nil, antgo.Text("向下滚动，再点击返回顶部。")))
	}
	return element.New("div", element.Props{ID: id, Style: semantic.Style{"height": "220px", "box-sizing": "border-box", "width": "100%", "overflow-y": "auto", "padding": "16px", "border": "1px solid var(--ant-color-border-secondary)", "border-radius": "6px"}}, rows...)
}

func backTopStage(scroll templ.Component, control templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"position": "relative", "width": "100%"}}, scroll, control)
}

func BackTopScenarios() []Scenario {
	position := func() semantic.Style {
		return semantic.Style{"position": "absolute", "inset-inline-start": "auto", "inset-block-start": "auto", "inset-inline-end": "20px", "inset-block-end": "20px"}
	}
	custom := backtop.Child(element.HTML("button"), backtop.ChildProps{
		Attrs:   templ.Attributes{"type": "button", "aria-label": "返回内容顶部"},
		Style:   semantic.Style{"width": "40px", "height": "40px", "padding": "0", "border": "0", "border-radius": "6px", "background": "var(--ant-color-primary)", "color": "white", "cursor": "pointer"},
		Content: content.Text("UP"),
	})
	draft := backtop.Child(element.HTML("div"), backtop.ChildProps{
		Style:   semantic.Style{"padding": "8px", "background": "var(--ant-color-bg-container)", "border": "1px solid var(--ant-color-border)", "border-radius": "6px"},
		Content: content.View(input.New(input.Props{ID: "backtop-normal-input", DefaultValue: option.Some("可编辑的 Go 内容"), Style: semantic.Style{"width": "140px"}})),
	})
	draftPosition := position()
	draftPosition["width"], draftPosition["height"] = "158px", "50px"
	return []Scenario{
		{ID: "backtop-basic", Title: "滚动容器", Description: "向下滚动 80px 后显示默认箭头，点击平滑返回容器顶部。", Wide: true, Content: backTopStage(backTopScroll("backtop-normal-scroll"), backtop.New(backtop.Props{ID: "backtop-normal-basic", Target: container.Element("backtop-normal-scroll"), VisibilityHeight: option.Some(80.0), Style: position()}))},
		{ID: "backtop-custom", Title: "自定义按钮", Description: "按钮始终显示，支持点击和键盘激活。", Wide: true, Content: backTopStage(backTopScroll("backtop-normal-custom-scroll"), backtop.New(backtop.Props{ID: "backtop-normal-custom", Target: container.Element("backtop-normal-custom-scroll"), VisibilityHeight: option.Some(0.0), Style: position(), Child: custom}))},
		{ID: "backtop-go", Title: "真实 Go 内容", Description: "滚动前后保留同一输入框及其编辑内容。", Wide: true, Content: backTopStage(backTopScroll("backtop-normal-go-scroll"), backtop.New(backtop.Props{ID: "backtop-normal-go", Target: container.Element("backtop-normal-go-scroll"), VisibilityHeight: option.Some(80.0), Style: draftPosition, Child: draft}))},
	}
}
