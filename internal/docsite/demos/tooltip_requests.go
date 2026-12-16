package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"strings"
)

var TooltipRequestA = state.New("tooltip-request-a-open", false)
var TooltipRequestB = state.New("tooltip-request-b-open", false)
var TooltipActorOpen = state.New("tooltip-actor-open", false)
var TooltipActorA = state.New("tooltip-actor-a-open", false)
var TooltipActorReply = state.New("tooltip-actor-reply", "")

func TooltipRequestMembers(mode string) templ.Component {
	phaseOne := strings.HasSuffix(mode, "-1")
	phaseZero := strings.HasSuffix(mode, "-0")
	mode = strings.TrimSuffix(strings.TrimSuffix(mode, "-1"), "-0")
	b := uniqueProps("tooltip-request-b", TooltipRequestB)
	b.Key = key.String("b")
	b.Placement = tooltip.Bottom
	b.Title = content.Text("请求 B")
	if mode == "align" {
		b.Align.Offset = []any{0, 0}
	}
	if mode == "root-class" {
		b.RootClass = "root-phase-0"
	}
	if mode == "color" {
		b.Color = option.Some("#123456")
	}
	if mode == "z-index" {
		b.ZIndex = option.Some(1111.0)
	}
	if phaseZero {
		return tooltipTrigger(b, "请求 B")
	}
	switch mode {
	case "placement":
		b.Placement = tooltip.Left
		if phaseOne {
			b.Placement = tooltip.Right
		}
	case "align":
		b.Align.Offset = []any{60, 25}
		if phaseOne {
			b.Align.Offset = []any{35, 17}
		}
	case "prefix":
		b.PrefixCls = "last-tooltip"
		if phaseOne {
			b.PrefixCls = "next-tooltip"
		}
	case "root-class":
		b.RootClass = "root-phase-2"
		if phaseOne {
			b.RootClass = "root-phase-1"
		}
	case "motion":
		b.MotionName = "native58-motion-two"
		if phaseOne {
			b.MotionName = "native58-motion-one"
		}
	case "color":
		b.Color = option.Some("#246810")
		if phaseOne {
			b.Color = option.Some("#fedcba")
		}
	case "arrow":
		b.Arrow = option.Some(false)
		if phaseOne {
			b.Arrow = option.Some(true)
			b.PointAtCenter = option.Some(true)
		}
	case "z-index":
		b.ZIndex = option.Some(3333.0)
		if phaseOne {
			b.ZIndex = option.Some(2222.0)
		}
	}
	return tooltipTrigger(b, "请求 B")
}

func TooltipActorMembers(mode string, first, second event.Binding[bool], explicit bool) templ.Component {
	if mode == "empty" || mode == "only-a" {
		return antgo.Text("成员退出，Provider 与原展示保留。")
	}
	generation, callback := "g1", first
	if mode == "g2" || mode == "pair-g2" {
		generation, callback = "g2", second
	}
	b := uniqueProps("tooltip-actor-b", TooltipActorOpen)
	b.Key = key.String("b")
	b.Placement = tooltip.Bottom
	b.OnOpenChange = callback
	b.Styles = semantic.Styles{"root": {"border-style": "solid", "border-width": "1px"}}
	if generation == "g2" {
		b.TriggerStyle = semantic.Style{"margin-left": "100px"}
		b.Styles = semantic.Styles{"root": {"border-style": "solid", "border-width": "5px"}}
	}
	if explicit {
		b.ZIndex = option.Some(1111.0)
	}
	b.Title = content.View(spinList(
		antgo.Text("实例 "+generation),
		input.New(input.Props{ID: "tooltip-actor-draft-" + generation, Key: key.String("draft"), DefaultValue: option.Some("草稿 " + generation)}),
		button.New(button.Props{ID: "tooltip-actor-portal-" + generation, OnClick: event.Do[button.Click](state.Set(TooltipActorReply, "portal:"+generation))}, antgo.Text("记录原实例")),
	))
	return tooltipTrigger(b, "实例 "+generation)
}

func TooltipRequestScenarios(request, actor event.Binding[input.Change], first, second event.Binding[bool], explicit bool) []Scenario {
	a := uniqueProps("tooltip-request-a", TooltipRequestA)
	a.Placement = tooltip.Bottom
	actorA := uniqueProps("tooltip-actor-a", TooltipActorA)
	actorA.Placement = tooltip.Bottom
	hover := func(id string) templ.Component {
		return tooltipTrigger(tooltip.Props{ID: id, Title: content.Text("移入浮层观察离开延迟"), Placement: tooltip.Bottom, MouseEnterDelay: option.Some(0.0), MouseLeaveDelay: option.Some(0.15)}, "触发器 → 浮层")
	}
	return []Scenario{
		{ID: "tooltip-popup-hover-demo", Title: "共享浮层的悬停行为", Description: "普通浮层在移入内容时取消离开延迟；Unique 浮层继续完成触发器的离开请求。", Content: spinList(hover("tooltip-hover-ordinary"), tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "tooltip-hover-unique"}, hover("tooltip-hover-unique")))},
		{ID: "tooltip-request-demo", Title: "待显示请求的静态配置", Description: "显示 A 后请求 B，在 A 入场结束前输入 placement / align / prefix / root-class / motion / color / arrow / z-index。本次交接保留请求时的配置，真正关闭再打开才采用新配置。", Wide: true, Content: tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "tooltip-request"}, spinList(
			input.New(input.Props{ID: "tooltip-request-mode", OnChange: request, Attrs: templ.Attributes{"aria-label": "静态请求模式"}}),
			button.New(button.Props{ID: "tooltip-request-show-a", OnClick: event.Do[button.Click](state.Set(TooltipRequestA, true))}, antgo.Text("显示 A")),
			button.New(button.Props{ID: "tooltip-request-show-b", OnClick: event.Do[button.Click](state.Set(TooltipRequestB, true))}, antgo.Text("请求 B")),
			button.New(button.Props{ID: "tooltip-request-hide", OnClick: event.Do[button.Click](state.Set(TooltipRequestA, false), state.Set(TooltipRequestB, false))}, antgo.Text("关闭")),
			tooltipTrigger(a, "请求 A"),
			antgo.Region("tooltip-request-members", TooltipRequestMembers("initial")),
		))},
		{ID: "tooltip-actor-demo", Title: "退出实例与保留浮层", Description: "输入 show、empty、g2、show、hide，观察旧草稿和回调所属实例；pair / show-a / show / only-a / pair-g2 用于检查待显示实例退出后的交接。", Wide: true, Content: config.Provider(config.Props{ID: "tooltip-actor-theme", Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "tooltip-actor-vars"}, Token: theme.Token{"fontSize": 14}, Components: map[string]theme.Component{"Tooltip": {Token: theme.Token{"fontSize": 22, "colorText": "#654321"}}}}}, tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "tooltip-actor"}, spinList(
			input.New(input.Props{ID: "tooltip-actor-mode", OnChange: actor, Attrs: templ.Attributes{"aria-label": "保留实例模式"}}),
			input.New(input.Props{ID: "tooltip-actor-reply", Bind: state.Bind(TooltipActorReply), Attrs: templ.Attributes{"aria-label": "实例回调记录"}}),
			config.Provider(config.Props{ID: "tooltip-actor-a-theme", Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "tooltip-actor-a-vars"}}}, tooltipTrigger(actorA, "入场 A")),
			antgo.Region("tooltip-actor-members", TooltipActorMembers("g1", first, second, explicit)),
		)))},
	}
}
