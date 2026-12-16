package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

const SelectPlaceholderExample = `selectbox.New(selectbox.Props[*string]{
    Placeholder: content.View(element.HTML("strong")(nil,
        antgo.Text("请选择城市"))),
    Options: cities,
})`

func SelectPlaceholderScenarios() []Scenario {
	choices := []selectbox.Option{
		{Value: "beijing", Label: content.Text("北京")},
		{Value: "shanghai", Label: content.Text("上海")},
		{Value: "shenzhen", Label: content.Text("深圳")},
	}
	placeholder := content.View(antgo.Group(
		element.HTML("strong")(nil, antgo.Text("选择城市")),
		antgo.Text(" · 输入名称搜索"),
	))
	return []Scenario{{
		ID: "select-placeholder-content", Title: "自定义占位内容",
		Description: "组合占位文字和元素，选择城市后自动隐藏，清空后重新显示。",
		Content: flex.New(flex.Props{Orientation: flex.Vertical, Gap: 12, Style: semantic.Style{"width": "320px", "max-width": "100%"}},
			selectbox.New(selectbox.Props[*string]{ID: "select90-placeholder-single", Options: choices, Placeholder: placeholder, ShowSearch: option.Some(true), AllowClear: true}),
			selectbox.New(selectbox.Props[[]string]{ID: "select90-placeholder-multiple", Mode: selectbox.Multiple, Options: choices, Placeholder: placeholder, AllowClear: true}),
		),
	}}
}
