package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

func countInfo(name string) expr.Expression { return expr.Get(expr.Value(), expr.Literal(name)) }

func graphemeCount() expr.Expression { return expr.Call("length", expr.Graphemes(expr.Value())) }
func graphemeClip() expr.Expression {
	return expr.Call("join", expr.Call("slice", expr.Graphemes(countInfo("value")), expr.Literal(0), countInfo("max")), expr.Literal(""))
}
func countDisplay() input.CountFormatter {
	return input.CountElement("strong", map[string]expr.Expression{"title": countInfo("value")}, input.CountText(expr.Array(countInfo("count"), expr.Literal(" / "), countInfo("maxLength"))))
}

func InputCounts(changed event.Binding[input.Change], refresh event.Binding[button.Click]) Scenario {
	shared := state.New("input-count-shared", "é👨‍👩‍👧‍👦🇨🇳")
	common := func(id string, strategy expr.Expression) templ.Component {
		return input.New(input.Props{ID: id, Bind: state.Bind(shared), Count: &input.CountConfig{Max: option.Some(5.0), Strategy: strategy, Show: true}, AllowClear: true, Attrs: templ.Attributes{"aria-label": id}})
	}
	return Scenario{ID: "input-count-demo", Title: "计数策略、格式与超限", Description: "同一模型分别按 UTF-16、code point 和 Unicode 17 grapheme 计数。count.max 只告警；显式 exceedFormatter 才在输入结束时裁剪，初值和 HTTP 配置更新不会裁剪。", Wide: true, Content: flex.New(flex.Props{Orientation: flex.Vertical, Gap: 12, Style: semantic.Style{"width": "100%"}},
		antgo.Text("同一份文本：UTF-16 / code point / grapheme"),
		common("input-count-utf16", expr.Expression{}), common("input-count-codepoints", expr.Call("length", expr.CodePoints(expr.Value()))), common("input-count-graphemes", graphemeCount()),
		antgo.Text("超限保留原文与自定义安全行内内容"),
		input.New(input.Props{ID: "input-count-warn", DefaultValue: option.Some("ABCDE123"), Count: &input.CountConfig{Max: option.Some(5.0), Show: countDisplay()}, AllowClear: true, Attrs: templ.Attributes{"aria-label": "只告警不截断"}}),
		input.New(input.Props{ID: "input-count-clip", DefaultValue: option.Some("é👨‍👩‍👧‍👦🇨🇳ABC"), Count: &input.CountConfig{Max: option.Some(5.0), Strategy: graphemeCount(), Show: countDisplay(), ExceedFormatter: graphemeClip()}, OnChange: changed, AllowClear: true, Attrs: templ.Attributes{"aria-label": "按 grapheme 裁剪"}}),
		input.New(input.Props{ID: "input-count-legacy-format", DefaultValue: option.Some("A😀B"), ShowCount: input.ShowCountOptions{Formatter: input.CountText(expr.Array(expr.Literal("长度 "), countInfo("count")))}, Attrs: templ.Attributes{"aria-label": "ShowCount formatter"}}),
		input.New(input.Props{ID: "input-count-zero", DefaultValue: option.Some("ABCD"), MaxLength: option.Some(6), Count: &input.CountConfig{Max: option.Some(0.0), Show: true}, Attrs: templ.Attributes{"aria-label": "count.max 零覆盖显示上限"}}),
		antgo.Region("input-count-region", InputCountTarget(false)),
		button.New(button.Props{ID: "input-count-refresh", OnClick: refresh}, antgo.Text("HTTP 更新计数上限")),
		input.New(input.Props{ID: "input-count-report", ReadOnly: true, Bind: state.Bind(state.New("input-count-report", "尚未输入")), Prefix: content.Text("Change"), Attrs: templ.Attributes{"aria-label": "裁剪后的 Go 通知"}}),
	)}
}

func InputCountTarget(updated bool) templ.Component {
	max := 5.0
	if updated {
		max = 3
	}
	return input.New(input.Props{ID: "input-count-region-value", DefaultValue: option.Some("同身份草稿😀"), Count: &input.CountConfig{Max: option.Some(max), Strategy: graphemeCount(), Show: countDisplay(), ExceedFormatter: graphemeClip()}, AllowClear: true, Attrs: templ.Attributes{"aria-label": "HTTP 配置更新保留草稿"}})
}
