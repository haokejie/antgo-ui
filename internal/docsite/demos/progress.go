package demos

import (
	"context"
	"errors"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"math"
	"strconv"
)

func progressList(nodes ...templ.Component) templ.Component {
	return element.HTML("div")(templ.Attributes{"class": "demo-progress-list"}, antgo.Group(nodes...))
}
func ProgressRegion(mode string) templ.Component {
	if mode == "empty" {
		return antgo.Text("进度区域已卸载")
	}
	value := float64(47)
	if n, e := strconv.ParseFloat(mode, 64); e == nil {
		value = n
	}
	p := progress.Props{ID: "progress-region-kept", Key: key.String("kept"), Type: progress.Circle, Size: 200, Percent: option.Some(value), Success: &progress.SuccessOptions{Percent: option.Some(float64(12))}, Format: func(n, s float64) content.Node {
		return content.View(antgo.Group(antgo.Text(fmt.Sprintf("%.1f / %.1f ", n, s)), input.New(input.Props{ID: "progress-region-child", Key: key.String("draft"), DefaultValue: option.Some("格式内容草稿"), Attrs: templ.Attributes{"aria-label": "进度格式草稿"}})))
	}}
	if mode == "mini" {
		p.Size = 20
		p.Format = func(n, s float64) content.Node {
			return content.View(input.New(input.Props{ID: "progress-region-child", Key: key.String("draft"), DefaultValue: option.Some("提示草稿"), Attrs: templ.Attributes{"aria-label": "进度格式草稿"}}))
		}
	}
	if mode == "bad" {
		p.Styles = semantic.Styles{"track": {"stroke": "red;display:none"}}
	}
	node := progress.New(p)
	if mode == "late" {
		return antgo.Group(node, templ.ComponentFunc(func(context.Context, io.Writer) error { return errors.New("progress demo late failure") }))
	}
	return node
}
func Progresses(region event.Binding[input.Change]) []Scenario {
	percent := state.New("progress-value", float64(25))
	success := state.New("progress-success-value", float64(0))
	buttons := []templ.Component{}
	for _, n := range []float64{-20, 0, 25, 49.9, 75, 100, 120} {
		buttons = append(buttons, button.New(button.Props{ID: fmt.Sprintf("progress-set-%s", strconv.FormatFloat(n, 'f', -1, 64)), OnClick: event.Do[button.Click](state.Set(percent, n))}, antgo.Text(fmt.Sprintf("%g%%", n))))
	}
	gradient := progress.Gradient{{Position: "0%", Color: "#108ee9"}, {Position: "100%", Color: "#87d068"}}
	return []Scenario{
		{ID: "progress-templ-demo", Title: "templ 声明", Description: "在 templ 中调用 progress.New，显示圆形进度条和成功进度。", Content: progressDeclDemo()},
		{ID: "progress-basic-demo", Title: "线条与状态", Description: "默认值、活动、异常和完成状态；成功部分独立显示。", Content: progressList(progress.New(progress.Props{ID: "progress-basic", Percent: option.Some(float64(37))}), progress.New(progress.Props{ID: "progress-active", Percent: option.Some(float64(55)), Status: progress.Active}), progress.New(progress.Props{ID: "progress-exception", Percent: option.Some(float64(68)), Status: progress.Exception}), progress.New(progress.Props{ID: "progress-complete", Percent: option.Some(float64(100))}), progress.New(progress.Props{ID: "progress-success", Percent: option.Some(float64(70)), Success: &progress.SuccessOptions{Percent: option.Some(float64(30))}}))},
		{ID: "progress-shapes-demo", Title: "圆环与仪表盘", Description: "两层进度使用独立百分比；缺口支持逻辑方向。", Content: progressList(progress.New(progress.Props{ID: "progress-circle", Type: progress.Circle, Percent: option.Some(float64(75))}), progress.New(progress.Props{ID: "progress-dashboard", Type: progress.Dashboard, Percent: option.Some(float64(75)), GapPlacement: "start"}), progress.New(progress.Props{ID: "progress-circle-error", Type: progress.Circle, Percent: option.Some(float64(60)), Status: progress.Exception}), progress.New(progress.Props{ID: "progress-circle-complete", Type: progress.Circle, Percent: option.Some(float64(100))}))},
		{ID: "progress-model-demo", Title: "本地模型", Description: "按钮更新同一个数值模型；绘制值与 ARIA 都使用限制在 0–100 的整体进度。", Wide: true, Content: progressList(antgo.Group(buttons...), button.New(button.Props{ID: "progress-success-set", OnClick: event.Do[button.Click](state.Set(success, float64(20)))}, antgo.Text("成功部分 20%")), progress.New(progress.Props{ID: "progress-bound-line", Bind: state.Bind(percent), Success: &progress.SuccessOptions{Bind: state.Bind(success)}}), progress.New(progress.Props{ID: "progress-bound-circle", Type: progress.Circle, Bind: state.Bind(percent), Success: &progress.SuccessOptions{Bind: state.Bind(success)}}), progress.New(progress.Props{ID: "progress-bound-dashboard", Type: progress.Dashboard, Bind: state.Bind(percent)}), progress.New(progress.Props{ID: "progress-bound-format", Bind: state.Bind(percent), FormatTemplate: option.Some("完成 {percent}%，成功 {successPercent}%")}))},
		{ID: "progress-aria-demo", Title: "原生 ARIA 声明", Description: "显式省略 aria-valuenow 时，本地更新也保留该声明。", Content: progress.New(progress.Props{ID: "progress-aria-omitted", Bind: state.Bind(percent), Attrs: templ.Attributes{"aria-valuenow": nil, "aria-label": "自定义进度声明"}})},
		{ID: "progress-position-demo", Title: "数值位置与尺寸", Description: "线条支持 start / center / end 内外文字、数字、二元尺寸与宽高对象。", Content: progressList(progress.New(progress.Props{ID: "progress-inner", Percent: option.Some(float64(65)), Size: progress.SizePair{Width: "100%", Height: option.Some(float64(22))}, StrokeColor: "#ffe58f", PercentPosition: progress.PercentPosition{Align: "center", Type: "inner"}}), progress.New(progress.Props{ID: "progress-position-start", Percent: option.Some(float64(37)), PercentPosition: progress.PercentPosition{Align: "start"}}), progress.New(progress.Props{ID: "progress-position-center", Percent: option.Some(float64(37)), PercentPosition: progress.PercentPosition{Align: "center"}}), progress.New(progress.Props{ID: "progress-size-small", Size: "small", Percent: option.Some(float64(37))}), progress.New(progress.Props{ID: "progress-size-box", Size: progress.SizeBox{Width: option.Some(float64(240)), Height: option.Some(float64(12))}, Percent: option.Some(float64(37)), StrokeLinecap: "butt"}))},
		{ID: "progress-steps-demo", Title: "分段进度", Description: "线条支持颜色数组和本地 rounding；圆形分段使用 Math.round 与扣除 success 后的进度。", Content: progressList(progress.New(progress.Props{ID: "progress-steps", Bind: state.Bind(percent), Steps: option.Some(float64(8)), StrokeColor: []string{"#f5222d", "#fa8c16", "#faad14", "#52c41a", "#13c2c2", "#1677ff", "#2f54eb", "#722ed1"}, RoundingMode: progress.Floor}), progress.New(progress.Props{ID: "progress-circle-steps", Type: progress.Circle, Percent: option.Some(float64(75)), Success: &progress.SuccessOptions{Percent: option.Some(float64(25))}, StepOptions: &progress.StepOptions{Count: 8, Gap: option.Some(float64(4))}, StrokeWidth: option.Some(float64(10))}))},
		{ID: "progress-gradient-demo", Title: "渐变", Description: "有序 Gradient：线条排序，圆形保持插入顺序。", Content: progressList(progress.New(progress.Props{ID: "progress-gradient-line", Percent: option.Some(float64(70)), StrokeColor: gradient}), progress.New(progress.Props{ID: "progress-gradient-circle", Type: progress.Circle, Percent: option.Some(float64(70)), StrokeColor: gradient}), progress.New(progress.Props{ID: "progress-gradient-dashboard", Type: progress.Dashboard, Percent: option.Some(float64(70)), StrokeColor: gradient}))},
		{ID: "progress-mini-demo", Title: "小圆环提示", Description: "20px 及以下圆环通过 Tooltip 展示真实格式内容。", Content: progressList(progress.New(progress.Props{ID: "progress-mini", Type: progress.Circle, Size: 20, Bind: state.Bind(percent)}), progress.New(progress.Props{ID: "progress-mini-widget", Type: progress.Dashboard, Size: 20, Percent: option.Some(float64(37)), Styles: semantic.Styles{"indicator": {"color": "#123456", "font-weight": "600"}}, Format: func(float64, float64) content.Node {
			return content.View(input.New(input.Props{ID: "progress-mini-child", DefaultValue: option.Some("小圆环格式内容"), Attrs: templ.Attributes{"aria-label": "小圆环草稿"}}))
		}}), tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "progress-mini-unique-scope"}, progress.New(progress.Props{ID: "progress-mini-unique", Type: progress.Circle, Size: 20, Percent: option.Some(float64(100)), Styles: semantic.Styles{"indicator": {"color": "#fadb14"}}})))},
		{ID: "progress-semantic-demo", Title: "Provider 与语义部位", Description: "root / body / rail / track / indicator；局部 Style 最后覆盖 root。Provider 空对象整体替换继承。", Content: config.Provider(config.Props{ComponentSize: config.Small, Progress: &semantic.Config{Class: "progress-provider-class", Style: semantic.Style{"padding": "4px"}, Styles: semantic.Styles{"track": {"background-color": "#722ed1"}}}}, progressList(progress.New(progress.Props{ID: "progress-provider", Percent: option.Some(float64(37)), Styles: semantic.Styles{"indicator": {"color": "#722ed1"}}}), config.Provider(config.Props{Progress: &semantic.Config{}}, progress.New(progress.Props{ID: "progress-provider-clear", Percent: option.Some(float64(37))}))))},
		{ID: "progress-region-demo", Title: "Go 格式内容与 Region", Description: "输入 80 / 25 / mini / same / reset / bad / late / empty。真实 Go 渲染重新执行 Format；同身份保留草稿，错误响应不提交。", Wide: true, Content: progressList(input.New(input.Props{ID: "progress-region-editor", OnChange: region, Attrs: templ.Attributes{"aria-label": "Progress 区域模式"}}), antgo.Region("progress-region-target", ProgressRegion("same")))},
		{ID: "progress-go-rounding-demo", Title: "Go 同步回调", Description: "任意同步 Go Format / Rounding 在实际 SSR 或 Region 渲染中执行。", Content: progress.New(progress.Props{ID: "progress-go-rounding", Steps: option.Some(float64(7)), Percent: option.Some(float64(43)), Rounding: func(n float64) float64 { return math.Floor(n) + 1 }, Format: func(p, s float64) content.Node { return content.Text(fmt.Sprintf("Go: %.0f%%", p)) }})},
		{ID: "progress-theme-demo", Title: "动态主题", Description: "默认、暗色、紧凑与 Progress token，进度实例不重建。", Wide: true, Content: config.Provider(config.Props{ID: "progress-theme-scope", Theme: &theme.Config{}}, themePanel("progress-theme-panel", "Progress · 主题", themeButton("progress-theme-default", "默认", config.SetTheme("progress-theme-scope", theme.Config{})), themeButton("progress-theme-dark", "暗色", config.SetTheme("progress-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("progress-theme-compact", "紧凑", config.SetTheme("progress-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})), themeButton("progress-theme-token", "组件 token", config.SetTheme("progress-theme-scope", theme.Config{Components: map[string]theme.Component{"Progress": {Token: theme.Token{"defaultColor": "#722ed1", "remainingColor": "#efdbff", "lineBorderRadius": 3, "circleTextColor": "#531dab", "circleTextFontSize": "19px", "circleIconFontSize": "23px"}}}})), progress.New(progress.Props{ID: "progress-theme-line", Percent: option.Some(float64(37))}), progress.New(progress.Props{ID: "progress-theme-circle", Type: progress.Circle, Percent: option.Some(float64(37))})))},
	}
}
