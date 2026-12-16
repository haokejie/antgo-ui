package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/splitter"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

const SplitterExample = `splitter.New(splitter.Props{
    Style: semantic.Style{"height": "200px"},
},
    splitter.Panel(splitter.PanelProps{
        DefaultSize: "40%", Min: "20%", Max: "70%",
    }, antgo.Text("左侧面板")),
    splitter.Panel(splitter.PanelProps{}, antgo.Text("右侧面板")),
)`

func SplitterScenarios() []Scenario {
	panel := func(text string, size any) splitter.PanelProps {
		return splitter.PanelProps{Content: content.Text(text), DefaultSize: size, Style: semantic.Style{"padding": "20px"}}
	}
	base := func(id string, items ...splitter.PanelProps) splitter.Props {
		return splitter.Props{ID: id, Style: semantic.Style{"height": "200px", "width": "100%", "box-shadow": "0 0 0 1px #f0f0f0"}, Items: items}
	}
	vertical := base("splitter-normal-vertical", panel("上方面板", "45%"), panel("下方面板", nil))
	vertical.Orientation = splitter.Vertical
	lazy := base("splitter-normal-lazy", panel("第一面板", "30%"), panel("第二面板", "40%"), panel("第三面板", nil))
	lazy.Lazy = true
	lazy.Items[0].Min = 60
	lazy.Items[1].Min = 60
	inputPanel := panel("", "45%")
	inputPanel.Content = content.View(input.New(input.Props{ID: "splitter-normal-input", DefaultValue: option.Some("折叠后保留的 Go 草稿"), Style: semantic.Style{"width": "100%"}, Attrs: templ.Attributes{"aria-label": "分隔面板草稿"}}))
	inputPanel.Collapsible = true
	other := panel("可展开、折叠的另一面板", nil)
	other.Collapsible = true
	collapse := base("splitter-normal-collapse", inputPanel, other)
	collapse.Collapsible = &splitter.CollapseConfig{Motion: true}
	sizes := state.New("splitter-demo-sizes", []float64{160, 240})
	model := base("splitter-normal-model", panel("模型控制的左侧", nil), panel("模型控制的右侧", nil))
	model.Bind = state.Bind(sizes)
	return []Scenario{
		{ID: "splitter-basic", Title: "基本分隔", Description: "拖动手柄调整左右面板，左侧限定在 20% 到 70% 之间。", Content: func() templ.Component {
			p := base("splitter-normal-basic", panel("左侧面板", "40%"), panel("右侧面板", nil))
			p.Items[0].Min, p.Items[0].Max = "20%", "70%"
			return splitter.New(p)
		}()},
		{ID: "splitter-vertical", Title: "纵向分隔", Description: "纵向手柄调整上下两块区域。", Content: splitter.New(vertical)},
		{ID: "splitter-lazy", Title: "懒更新与多面板", Description: "拖动时显示预览线，松开后再提交面板尺寸。", Content: splitter.New(lazy)},
		{ID: "splitter-collapse", Title: "折叠与 Go 内容", Description: "使用手柄上的箭头折叠或展开，也支持 Enter 和空格；默认保留输入草稿。", Content: splitter.New(collapse)},
		{ID: "splitter-model", Title: "模型控制", Description: "拖动与外部按钮共用同一份尺寸模型。", Content: antgo.Group(button.New(button.Props{ID: "splitter-normal-reset", OnClick: event.Do[button.Click](state.Set(sizes, []float64{160, 240}))}, antgo.Text("恢复初始尺寸")), splitter.New(model))},
	}
}
