package demos

import (
	"encoding/base64"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/watermark"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

const WatermarkExample = `watermark.New(watermark.Props{
    Content: []string{"AntGo UI", "内部资料"},
}, pageContent)`

func watermarkDocument() templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"min-height": "160px", "padding": "24px"}},
		element.HTML("h3")(nil, antgo.Text("项目资料")),
		element.HTML("p")(nil, antgo.Text("在正文上添加平铺水印，标记资料来源与使用范围。")),
		element.HTML("p")(nil, antgo.Text("文字、图片与字体设置可以配合不同内容使用。")),
	)
}

func WatermarkScenarios() []Scenario {
	image := "data:image/svg+xml;base64," + base64.StdEncoding.EncodeToString([]byte(`<svg xmlns="http://www.w3.org/2000/svg" width="120" height="32"><text x="4" y="24" font-family="Arial,sans-serif" font-size="24" fill="#1677ff" fill-opacity=".2">AntGo UI</text></svg>`))
	gradient := watermark.LinearGradient{X0: 0, Y0: 0, X1: 150, Y1: 0, Stops: []watermark.ColorStop{{Offset: 0, Color: "rgba(22,119,255,.2)"}, {Offset: 1, Color: "rgba(114,46,209,.2)"}}}
	return []Scenario{
		{ID: "watermark-basic", Title: "文字水印", Description: "在内容上平铺文字标记。", Wide: true, Content: watermark.New(watermark.Props{ID: "watermark-normal", Content: "AntGo UI"}, watermarkDocument())},
		{ID: "watermark-lines", Title: "多行文字", Description: "同时显示名称与资料标记。", Wide: true, Content: watermark.New(watermark.Props{ID: "watermark-normal-lines", Content: []string{"AntGo UI", "内部资料"}}, watermarkDocument())},
		{ID: "watermark-font", Title: "字体与间距", Description: "设置字体、角度和水印之间的距离。", Wide: true, Content: watermark.New(watermark.Props{ID: "watermark-normal-font", Content: "内部资料", Rotate: option.Some(0.0), Gap: []float64{40, 40}, Font: watermark.Font{FontSize: 18, FontWeight: "bold", Color: "rgba(0,0,0,.12)"}}, watermarkDocument())},
		{ID: "watermark-image", Title: "图片水印", Description: "使用图片作为平铺标记。", Wide: true, Content: watermark.New(watermark.Props{ID: "watermark-normal-image", Image: image, Width: option.Some(120.0), Height: option.Some(32.0)}, watermarkDocument())},
		{ID: "watermark-gradient", Title: "渐变颜色", Description: "使用渐变绘制文字颜色。", Wide: true, Content: watermark.New(watermark.Props{ID: "watermark-normal-gradient", Content: "AntGo UI", Font: watermark.Font{Color: gradient}}, watermarkDocument())},
	}
}
