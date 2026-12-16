package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

const SliderExample = `volume := state.New("volume", 30.0)
slider.New(slider.Props[float64]{
    ID: "volume-slider", Bind: state.Bind(volume),
    Min: option.Some(0.0), Max: option.Some(100.0),
    Step: option.Some(5.0),
})`

func SliderScenarios() []Scenario {
	value := state.New("slider-normal-value", 30.0)
	ref := slider.NewRef("slider-normal-ref")
	wrap := func(children ...templ.Component) templ.Component {
		return element.New("div", element.Props{Style: semantic.Style{"width": "100%"}}, children...)
	}
	return []Scenario{
		{ID: "slider-basic", Title: "基本滑动条", Description: "拖动滑块或使用方向键调整数值，模型与提示实时更新。", Content: wrap(slider.New(slider.Props[float64]{ID: "slider-normal-basic", Bind: state.Bind(value), Step: option.Some(5.0), AriaLabelForHandle: "音量"}))},
		{ID: "slider-range", Title: "范围选择", Description: "分别调整两个滑块选择范围，也可拖动整段范围。", Content: wrap(slider.New(slider.Props[[]float64]{ID: "slider-normal-range", Range: slider.RangeConfig{DraggableTrack: true}, DefaultValue: option.Some([]float64{20, 60}), AriaLabelForHandle: []string{"起点", "终点"}}))},
		{ID: "slider-marks", Title: "刻度与步长", Description: "将步长设为空值后，仅选择已有刻度；数值为 0 的标签仍正常显示。", Content: wrap(slider.New(slider.Props[float64]{ID: "slider-normal-marks", DefaultValue: option.Some(25.0), Step: option.Null[float64](), Dots: true, Marks: []slider.Mark{{Value: 0, Label: content.Number(0)}, {Value: 25, Label: content.Text("25")}, {Value: 50, Label: content.Text("50")}, {Value: 75, Label: content.Text("75")}, {Value: 100, Label: content.Text("100")}}, AriaLabelForHandle: "刻度值"}))},
		{ID: "slider-vertical", Title: "垂直与反向", Description: "垂直滑动条支持反向布局，键盘操作沿当前方向调整。", Content: element.New("div", element.Props{Style: semantic.Style{"display": "flex", "gap": "48px", "width": "100%", "height": "180px"}},
			slider.New(slider.Props[float64]{ID: "slider-normal-vertical", Orientation: slider.Vertical, DefaultValue: option.Some(25.0), Style: semantic.Style{"height": "160px"}, AriaLabelForHandle: "垂直值"}),
			slider.New(slider.Props[float64]{ID: "slider-normal-reverse", Orientation: slider.Vertical, Reverse: true, DefaultValue: option.Some(75.0), Style: semantic.Style{"height": "160px"}, AriaLabelForHandle: "反向值"}),
		)},
		{ID: "slider-content", Title: "焦点与禁用", Description: "Ref 聚焦实际滑块；禁用时保持数值和展示，停止用户调整。", Content: wrap(
			slider.New(slider.Props[float64]{Ref: ref, DefaultValue: option.Some(40.0), AriaLabelForHandle: "可聚焦值"}),
			button.New(button.Props{ID: "slider-normal-focus", OnClick: event.Do[button.Click](ref.Focus())}, antgo.Text("聚焦滑块")),
			slider.New(slider.Props[float64]{ID: "slider-normal-disabled", DefaultValue: option.Some(40.0), Disabled: true, AriaLabelForHandle: "禁用值"}),
		)},
	}
}
