package demos

import (
	"net/http"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/image"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

const ImageExample = `image.PreviewGroup(image.GroupProps{},
    image.New(image.Props{
        Src: "/static/card-cover.svg", Width: 240,
        Alt: option.Some("蓝色山峦插画"),
    }),
    image.New(image.Props{
        Src: "/static/empty-illustration.svg", Width: 120,
        Alt: option.Some("空状态插画"),
    }),
)`

func ImageScenarios(_ *http.ServeMux, _ *antgo.App) ([]Scenario, error) {
	row := func(children ...templ.Component) templ.Component {
		return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "align-items": "center", "gap": "16px", "width": "100%", "min-width": "0"}}, children...)
	}
	opened := state.New("image-normal-open-model", false)
	return []Scenario{
		{ID: "image-basic", Title: "基本预览", Description: "点击图片打开预览，使用操作栏缩放、旋转或翻转，按 Escape 关闭。", Content: row(image.New(image.Props{ID: "image-normal-basic", Src: "/static/card-cover.svg", Alt: option.Some("蓝色山峦插画"), Width: 240}))},
		{ID: "image-cover", Title: "自定义封面", Description: "封面使用真实 Go 内容；Preview 为 false 时仅显示图片。", Content: row(
			image.New(image.Props{ID: "image-normal-cover", Src: "/static/card-cover.svg", Width: 240, Alt: option.Some("带自定义封面的插画"), Preview: image.Preview{Cover: image.Cover{Placement: "bottom", Node: content.View(element.New("strong", element.Props{ID: "image-normal-cover-label"}, antgo.Text("查看大图")))}}}),
			image.New(image.Props{ID: "image-normal-disabled", Src: "/fixtures/image-audit/green80x120.svg", Width: 80, Alt: option.Some("关闭预览的绿色图片"), Preview: false}),
		)},
		{ID: "image-fallback", Title: "加载失败回退", Description: "原地址返回 404 后显示 Fallback 图片，仍沿真实图片加载与预览流程。", Content: row(image.New(image.Props{ID: "image-normal-fallback", Src: "/fixtures/image-audit/missing.svg", Fallback: option.Some("/static/card-cover.svg"), Width: 240, Alt: option.Some("加载失败后的替代插画")}))},
		{ID: "image-progress", Title: "进度占位", Description: "Image 专用占位层支持不定进度与百分比。未提供 Src 时仅展示占位，不创建图片或预览。", Content: row(
			image.New(image.Props{Width: 240, Height: 120, Placeholder: image.Placeholder{Progress: &image.Progress{}}}),
			image.New(image.Props{Width: 240, Height: 120, Placeholder: image.Placeholder{Progress: &image.Progress{Percent: option.Some(65.0)}}}),
		)},
		{ID: "image-group", Title: "分组预览", Description: "同组图片共享预览，通过左右按钮或方向键切换；操作栏显示当前图片序号。", Content: row(image.PreviewGroup(image.GroupProps{ID: "image-normal-group"},
			image.New(image.Props{ID: "image-normal-group-blue", Src: "/fixtures/image-audit/blue120x80.svg", Width: 120, Alt: option.Some("蓝色横幅")}),
			image.New(image.Props{ID: "image-normal-group-green", Src: "/fixtures/image-audit/green80x120.svg", Width: 80, Alt: option.Some("绿色竖幅")}),
			image.New(image.Props{ID: "image-normal-group-red", Src: "/fixtures/image-audit/red160x90.svg", Width: 120, Alt: option.Some("红色横幅")}),
		))},
		{ID: "image-controlled", Title: "模型控制打开状态", Description: "Bind 使用同一布尔模型接入按钮和预览开关，无需编写页面脚本。", Content: row(
			button.New(button.Props{ID: "image-normal-open", OnClick: event.Do[button.Click](state.Set(opened, true))}, antgo.Text("打开预览")),
			image.New(image.Props{ID: "image-normal-controlled", Src: "/static/card-cover.svg", Width: 180, Alt: option.Some("由模型控制的插画"), Preview: image.Preview{Bind: state.Bind(opened)}}),
		)},
	}, nil
}
