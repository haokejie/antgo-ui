package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
)

const RegionShared = "region-shared"

func Regions(update, child event.Binding[input.Change]) []Scenario {
	shared := state.New(RegionShared, "初始共享值")
	return []Scenario{{ID: "region-example", Title: "区域替换与状态保留", Description: "输入新版本触发 Go 片段；稳定 ID/Key 保留本地草稿。reset 清除本地状态，controlled 使用服务端受控值，lazy 按需加载 Checkbox，reorder 调整列表顺序。", Content: regionExample(update, child, shared)}}
}
func RegionEditor(version string) templ.Component {
	props := input.Props{ID: "region-edit", Key: key.String("edit"), DefaultValue: option.Some("服务端初值 · " + version), Attrs: templ.Attributes{"aria-label": "本地草稿"}}
	if version == "controlled" {
		props.DefaultValue = option.Value[string]{}
		props.Value = option.Some("服务端指定值")
	}
	if version == "disabled" {
		props.Disabled = option.Some(true)
	}
	if version == "swap" {
		return checkbox.New(checkbox.Props{ID: "region-edit", Key: key.String("edit")}, antgo.Text("类型已变为 Checkbox"))
	}
	return input.New(props)
}
func RegionRows(version string) []string {
	if version == "reorder" {
		return []string{"b", "a"}
	}
	return []string{"a", "b"}
}
func RegionFeedback(version string) templ.Component {
	ref := message.NewRef("region-message-holder")
	return antgo.Group(
		message.NewHolder(message.HolderProps{Ref: ref, Key: key.String("feedback-" + version)}),
		button.New(button.Props{ID: "region-feedback", OnClick: event.Do[button.Click](ref.Success("区域消息"))}, antgo.Text("区域内消息")),
	)
}
