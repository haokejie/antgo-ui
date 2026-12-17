package docsite

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

const installCommand = "go get github.com/haokejie/antgo-ui@latest"

type homeSample struct {
	name, label, path string
	control           templ.Component
}

func homeSamples() []homeSample {
	percent := state.New("home-percent", 75.0)
	level := state.New("home-level", 60.0)
	first := state.New("home-first", true)
	second := state.New("home-second", false)
	confirm := button.New(button.Props{
		ID: "home-confirm", Type: button.Primary, AutoInsertSpace: option.Some(false),
		OnClick: event.Do[button.Click](state.Set(percent, 100.0), message.Success("已确认，进度已完成")),
	}, antgo.Text("确定"))
	cancel := button.New(button.Props{
		ID: "home-cancel", AutoInsertSpace: option.Some(false),
		OnClick: event.Do[button.Click](state.Set(percent, 75.0), state.Set(level, 60.0),
			state.Set(first, true), state.Set(second, false), message.Info("已取消，示例已重置")),
	}, antgo.Text("取消"))
	return []homeSample{
		{"Button", "按钮", "/components/button", antgo.Group(confirm, cancel)},
		{"Slider", "滑动输入条", "/components/slider", slider.New(slider.Props[float64]{
			ID: "home-slider", Bind: state.Bind(level), AriaLabelForHandle: "滑动输入条示例",
			Tooltip: &slider.TooltipConfig{Props: tooltip.Props{Open: option.Some(true)}},
		})},
		{"Switch", "开关", "/components/switch", antgo.Group(
			switcher.New(switcher.Props{ID: "home-first", Bind: state.Bind(first), Attrs: templ.Attributes{"aria-label": "第一个开关"}}),
			switcher.New(switcher.Props{ID: "home-second", Bind: state.Bind(second), Attrs: templ.Attributes{"aria-label": "第二个开关"}}),
		)},
		{"Progress", "进度条", "/components/progress", progress.New(progress.Props{
			ID: "home-progress", Type: progress.Circle, Bind: state.Bind(percent),
			Attrs: templ.Attributes{"aria-label": "示例进度", "title": "使用确定按钮完成进度，取消按钮重置示例"},
		})},
	}
}
