package demos

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/qrcode"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
)

const QRCodeExample = `qrcode.New(qrcode.Props{
    Value: "https://ant.design",
    Type: qrcode.SVG,
    Size: option.Some(160.0),
    ErrorLevel: qrcode.H,
})`

func qrCodePreview(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "gap": "24px", "flex-wrap": "wrap", "align-items": "center"}}, children...)
}

func QRCodeScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	refresh, err := event.NewEndpoint[qrcode.Refresh]("/actions/qrcode/normal-refresh", func(context.Context, qrcode.Refresh) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("qrcode-normal-refresh-region", qrcode.New(qrcode.Props{ID: "qrcode-normal-refresh", Value: "AntGo UI refreshed", Type: qrcode.SVG}))}}, nil
	}, event.WithRegions("qrcode-normal-refresh-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	levels := []templ.Component{}
	for _, level := range []qrcode.ErrorLevel{qrcode.L, qrcode.M, qrcode.Q, qrcode.H} {
		levels = append(levels, element.New("div", element.Props{}, qrcode.New(qrcode.Props{Value: "AntGo UI", Type: qrcode.SVG, ErrorLevel: level, Size: option.Some(128.0)}), element.HTML("p")(nil, antgo.Text(string(level)))))
	}
	return []Scenario{
		{ID: "qrcode-basic", Title: "基本使用", Description: "支持 Canvas 和 SVG 两种输出方式。", Wide: true, Content: qrCodePreview(qrcode.New(qrcode.Props{ID: "qrcode-normal-canvas", Value: "https://ant.design"}), qrcode.New(qrcode.Props{ID: "qrcode-normal-svg", Value: "https://ant.design", Type: qrcode.SVG}))},
		{ID: "qrcode-levels", Title: "纠错等级", Description: "根据内容和识别环境选择 L、M、Q 或 H 等级。", Wide: true, Content: qrCodePreview(levels...)},
		{ID: "qrcode-colors", Title: "颜色与边框", Description: "设置前景、背景、留白和边框。", Wide: true, Content: qrCodePreview(qrcode.New(qrcode.Props{ID: "qrcode-normal-color", Value: "AntGo UI", Type: qrcode.SVG, Color: option.Some("#0958d9"), BgColor: option.Some("#e6f4ff"), MarginSize: option.Some(2.0)}), qrcode.New(qrcode.Props{Value: "AntGo UI", Bordered: option.Some(false)}))},
		{ID: "qrcode-status", Title: "加载与已扫描", Description: "二维码可以显示加载和已扫描状态。", Wide: true, Content: qrCodePreview(qrcode.New(qrcode.Props{Value: "AntGo UI", Status: qrcode.Loading}), qrcode.New(qrcode.Props{Value: "AntGo UI", Type: qrcode.SVG, Status: qrcode.Scanned}))},
		{ID: "qrcode-refresh", Title: "过期与刷新", Description: "点击刷新按钮，通过 Go 事件更新二维码内容和状态。", Content: antgo.Region("qrcode-normal-refresh-region", qrcode.New(qrcode.Props{ID: "qrcode-normal-refresh", Value: "AntGo UI expired", Type: qrcode.SVG, Status: qrcode.Expired, OnRefresh: refresh.Binding()}))},
	}, nil
}
