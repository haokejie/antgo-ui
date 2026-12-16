package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

func checkboxControls() Scenario {
	ref, choice := checkbox.NewRef("notify-check"), checkbox.NewRef("notify-weekly")
	status := state.New("notify-event", "等待操作")
	disabled := state.New("notify-lock", false)
	listen := func(text string) event.Binding[event.DOMEvent] {
		return event.Do[event.DOMEvent](state.Set(status, text))
	}
	resolve := func(info semantic.Info) semantic.Slots {
		p := info.Props.(checkbox.Props)
		if p.Disabled.Or(false) {
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": "notify-locked"}, Styles: semantic.Styles{"label": {"color": "#777777"}}}
		}
		if p.Checked.Or(false) {
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": "notify-active", "label": "notify-highlight"}, Styles: semantic.Styles{"label": {"color": "#126342", "font-weight": "600"}}}
		}
		return semantic.Slots{}
	}
	return Scenario{ID: "checkbox-controls", Title: "焦点、键盘和选中样式", Description: "聚焦复选框后按空格切换选中状态，事件记录会随操作更新。独立复选框和分组选项共用图标与标签样式。", Content: config.Provider(config.Props{ID: "notify-config", Checkbox: &semantic.Config{ClassNames: semantic.ClassNames{"root": "notify-base", "icon": "notify-icon", "label": "notify-text"}, Styles: semantic.Styles{"icon": {"border-radius": "6px"}}}},
		datepickerNormalColumn(
			checkbox.New(checkbox.Props{Ref: ref, OnFocus: listen("获得焦点"), OnBlur: listen("失去焦点"), OnKeyDown: listen("按下键盘"), DisabledWhen: state.Truth(disabled), ResolveSemantic: resolve, ClassNames: semantic.ClassNames{"root": "notify-personal", "icon": "notify-local"}, Styles: semantic.Styles{"icon": {"border-radius": "4px"}}}, antgo.Text("接收通知")),
			checkbox.Group(checkbox.GroupProps[string]{ID: "notify-group", Options: []checkbox.GroupOption[string]{
				{Ref: choice, Value: "weekly", Label: antgo.Text("每周摘要"), OnFocus: listen("已聚焦每周摘要"), OnKeyDown: listen("摘要按键"), ResolveSemantic: resolve},
				{ID: "notify-monthly", Value: "monthly", Label: antgo.Text("每月报告")},
			}}),
			element.New("div", element.Props{Style: semantic.Style{"display": "flex", "gap": "8px", "flex-wrap": "wrap"}},
				button.New(button.Props{ID: "notify-focus", OnClick: event.Do[button.Click](ref.Focus())}, antgo.Text("聚焦通知")),
				button.New(button.Props{ID: "notify-blur", Events: event.DOMEvents{{Type: event.MouseDown, PreventDefault: true, Binding: listen("准备移开焦点")}}, OnClick: event.Do[button.Click](ref.Blur())}, antgo.Text("移开焦点")),
				button.New(button.Props{ID: "notify-disable", OnClick: event.Do[button.Click](state.Toggle(disabled))}, antgo.Text("切换禁用")),
				button.New(button.Props{ID: "notify-focus-group", OnClick: event.Do[button.Click](choice.Focus())}, antgo.Text("聚焦摘要"))),
			input.New(input.Props{ID: "notify-status", ReadOnly: true, Bind: state.Bind(status)}),
		))}
}
