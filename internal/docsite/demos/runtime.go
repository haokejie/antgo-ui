package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
)

const ReplyModel = "server-reply"
const RuntimeMessageHolderID = "runtime-message-holder"

func Runtime(save event.Binding[button.Click], echo event.Binding[input.Change]) []Scenario {
	enabled := state.New("runtime-enabled", false)
	name := state.New("runtime-name", "")
	reply := state.New(ReplyModel, "尚未请求")
	return []Scenario{
		{ID: "runtime-local", Title: "声明式联动", Description: "两个 Checkbox 共享一个模型，Button 订阅同一条件；点击切换不请求服务器。", Content: antgo.Group(
			checkbox.New(checkbox.Props{ID: "enabled", Bind: state.Bind(enabled)}, antgo.Text("允许继续")),
			checkbox.New(checkbox.Props{ID: "enabled-mirror", Bind: state.Bind(enabled)}, antgo.Text("同步复选框")),
			button.New(button.Props{ID: "continue", Type: button.Primary, DisabledWhen: state.Not(enabled)}, antgo.Text("继续")),
			button.New(button.Props{ID: "toggle", OnClick: event.Do[button.Click](state.Toggle(enabled))}, antgo.Text("切换允许状态")),
			button.New(button.Props{ID: "toggle-twice", OnClick: event.Do[button.Click](state.Toggle(enabled), state.Toggle(enabled))}, antgo.Text("双次切换")),
		)},
		{ID: "runtime-input", Title: "模型绑定与清除", Description: "两个 Input 共用一个值，保留受控字段所有权；右侧只读。", Content: antgo.Group(
			input.New(input.Props{ID: "name", Bind: state.Bind(name), Placeholder: "输入姓名", AllowClear: true}),
			input.New(input.Props{ID: "name-mirror", Bind: state.Bind(name), ReadOnly: true, Placeholder: "同步结果"}),
			button.New(button.Props{ID: "clear-model", OnClick: event.Do[button.Click](state.Set(name, ""))}, antgo.Text("重置模型")),
		)},
		{ID: "runtime-ownership", Title: "受控与非受控", Description: "静态受控值等待外部所有者更新；默认值只初始化本地状态。", Content: antgo.Group(
			checkbox.New(checkbox.Props{ID: "static-checked", Checked: option.Some(false)}, antgo.Text("静态受控（保持关闭）")),
			checkbox.New(checkbox.Props{ID: "uncontrolled-checked", DefaultChecked: option.Some(false)}, antgo.Text("非受控（本地更新）")),
			input.New(input.Props{ID: "static-input", Value: option.Some("固定值")}),
		)},
		{ID: "runtime-server", Title: "类型化 Go 事件", Description: "按钮与查询输入共用右侧结果。多个请求重叠时，同一模型保留较新请求的结果；等待期间的新本地编辑也会保留。按钮使用显式 POST 端点返回模型赋值和消息。", Content: antgo.Group(
			element.New("div", element.Props{ID: "runtime-feedback-owner"},
				message.NewHolder(message.HolderProps{Ref: message.NewRef(RuntimeMessageHolderID)}),
				button.New(button.Props{ID: "server-action", Type: button.Primary, OnClick: save}, antgo.Text("请求 Go 端点")),
			),
			input.New(input.Props{ID: "server-reply", Bind: state.Bind(reply), ReadOnly: true}),
			input.New(input.Props{ID: "query", Placeholder: "输入查询内容", OnChange: echo}),
		)},
	}
}
