package qrcodedemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/components/qrcode"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

const target = "https://ant.design/"
const icon = "/static/docs/samples/avatar.svg"

// Demo: base
func Base() templ.Component {
	text := state.New("qrcode-text", target)
	value := expr.Get(expr.Values(), expr.Literal("value"))
	encoded := expr.If(expr.Call("equal", value, expr.Literal("")), expr.Literal("-"), value)
	return flex.New(flex.Props{Orientation: flex.Vertical, Align: "center", Gap: 8},
		qrcode.New(qrcode.Props{Bind: state.Bind(text)}),
		input.New(input.Props{DefaultValue: option.Some(target), MaxLength: option.Some(60), Placeholder: "-",
			OnChange: event.Do[input.Change](state.Update(text, encoded))}),
	)
}

// Demo: icon
func Icon() templ.Component {
	return qrcode.New(qrcode.Props{Value: target, Icon: icon, ErrorLevel: qrcode.H})
}

func states(id string, render func(qrcode.StatusRenderInfo) content.Node) templ.Component {
	refreshed := state.New(id, false)
	example := func(status qrcode.Status) templ.Component {
		return qrcode.New(qrcode.Props{Value: target, Status: status, StatusRender: render, OnRefresh: event.Do[qrcode.Refresh](state.Set(refreshed, true))})
	}
	return row(example(qrcode.Loading),
		antgo.ShowWhen(state.Not(refreshed), example(qrcode.Expired)),
		antgo.ShowWhen(state.Truth(refreshed), example(qrcode.Active)),
		example(qrcode.Scanned),
	)
}

// Demo: status
func Status() templ.Component {
	return states("qr-status", nil)
}

// Demo: customStatusRender
func CustomStatusRender() templ.Component {
	return states(
		"qr-custom-status",
		func(info qrcode.StatusRenderInfo) content.Node {
			switch info.Status {
			case qrcode.Loading:
				return content.View(stack(spin.New(spin.Props{}), antgo.Text("Loading...")))
			case qrcode.Expired:
				return content.View(stack(
					antgo.Group(icons.CloseCircleOutlined(), antgo.Text(" "+info.Locale.Expired)),
					info.RefreshButton(button.Props{Type: button.Link, Icon: icons.ReloadOutlined()}, antgo.Text(info.Locale.Refresh)),
				))
			case qrcode.Scanned:
				return content.View(element.New("span", element.Props{Style: semantic.Style{"color": "green"}}, icons.CheckCircleOutlined(), antgo.Text(" "+info.Locale.Scanned)))
			}
			return content.Null()
		},
	)
}

// Demo: type
func Type() templ.Component {
	return row(
		qrcode.New(qrcode.Props{Type: qrcode.Canvas, Value: target}),
		qrcode.New(qrcode.Props{RenderMode: qrcode.Server, Type: qrcode.SVG, Value: target}),
	)
}

// Demo: customSize
func CustomSize() templ.Component {
	size := state.New("qrcode-size", 160.0)
	adjust := func(glyph templ.Component, label string, delta, limit float64, comparison string) templ.Component {
		next := expr.Call("add", expr.Value(), expr.Literal(delta))
		limited := expr.If(expr.Call(comparison, next, expr.Literal(limit)), expr.Literal(limit), next)
		return button.New(button.Props{
			Icon: glyph, DisabledWhen: state.Is(size, limit),
			OnClick: event.Do[button.Click](state.Update(size, limited)),
		}, antgo.Text(label))
	}
	return stack(
		space.Compact(space.CompactProps{}, adjust(icons.MinusOutlined(), "Smaller", -10, 48, "less"), adjust(icons.PlusOutlined(), "Larger", 10, 300, "greater")),
		qrcode.New(qrcode.Props{
			Value: target, ErrorLevel: qrcode.H, Icon: icon,
			BindSize: state.Bind(size), IconSizeRatio: option.Some(0.25),
		}),
	)
}

// Demo: customColor
func CustomColor() templ.Component {
	return row(
		qrcode.New(qrcode.Props{Value: target, Color: option.Some("#52c41a")}),
		qrcode.New(qrcode.Props{Value: target, Color: option.Some("#1677ff"), BgColor: option.Some("#f5f5f5")}),
	)
}

// Demo: download
func Download() templ.Component {
	kind := state.New("qr-download-format", "canvas")
	preview := func(format string) templ.Component {
		return antgo.ShowWhen(state.Is(kind, format), stack(
			qrcode.New(qrcode.Props{Type: qrcode.Type(format), Value: target, BgColor: option.Some("rgba(255,255,255,0.5)")}),
			button.New(button.Props{Type: button.Primary, Class: "demo-qr-download-button"}, antgo.Text("Download")),
		))
	}
	return stack(
		segmented.New(segmented.Props[string]{
			Options: segmented.Values("canvas", "svg"),
			Bind:    state.Bind(kind),
			Style:   semantic.Style{"align-self": "flex-start"},
		}),
		preview("canvas"), preview("svg"),
	)
}

// Demo: errorlevel
func Errorlevel() templ.Component {
	level := state.Bind(state.New("qrcode-error-level", "L"))
	return flex.New(flex.Props{Orientation: flex.Vertical, Align: "start", Gap: 16},
		qrcode.New(qrcode.Props{
			Value:          "https://gw.alipayobjects.com/zos/rmsportal/KDpgvguMpGfqaHPjicRK.svg",
			BindErrorLevel: level,
		}),
		segmented.New(segmented.Props[string]{Options: segmented.Values("L", "M", "Q", "H"), Bind: level}),
	)
}

// Demo: Popover
func Popover() templ.Component {
	return popover.New(
		popover.Props{Content: content.View(qrcode.New(qrcode.Props{Value: "https://ant.design", Bordered: option.Some(false)}))},
		button.New(button.Props{Type: button.Primary}, antgo.Text("Hover me")),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	border := func(color, bg string) semantic.Styles {
		return semantic.Styles{"root": {"border": "2px solid " + color, "background-color": bg, "border-radius": "8px", "padding": "16px"}}
	}
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(qrcode.Props).Type == qrcode.Canvas {
			return semantic.Slots{Styles: border("#ff4d4f", "rgba(255,77,79,0.1)")}
		}
		return semantic.Slots{}
	}
	return row(
		qrcode.New(qrcode.Props{Value: target, Styles: border("#1890ff", "rgba(24,144,255,0.1)")}),
		qrcode.New(qrcode.Props{Value: target, Type: qrcode.Canvas, Icon: icon, ResolveSemantic: resolve}),
	)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Wrap: true, Gap: 16, Align: "center"}, items...)
}
