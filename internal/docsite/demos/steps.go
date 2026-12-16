package demos

import (
	"github.com/haokejie/antgo-ui/components/steps"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
)

const StepsExample = `steps.New(steps.Props{
    Current: option.Some(1.0),
    Items: []steps.Item{
        {Title: content.Text("提交申请"), Content: content.Text("填写必要信息")},
        {Title: content.Text("审核中"), Content: content.Text("等待审核结果")},
        {Title: content.Text("完成")},
    },
})`

func normalStepsItems() []steps.Item {
	return []steps.Item{
		{Title: content.Text("提交申请"), Content: content.Text("填写必要信息")},
		{Title: content.Text("审核中"), Content: content.Text("等待审核结果")},
		{Title: content.Text("完成"), Content: content.Text("查看办理结果")},
	}
}

func StepsScenarios() []Scenario {
	return []Scenario{
		{ID: "steps-basic", Title: "基本步骤", Description: "展示当前进度，以及已完成和待处理的步骤。", Wide: true, Content: steps.New(steps.Props{ID: "steps-normal", Current: option.Some(1.0), Items: normalStepsItems()})},
		{ID: "steps-select", Title: "切换步骤", Description: "点击步骤或使用 Tab、Enter、空格进行切换。", Wide: true, Content: steps.New(steps.Props{ID: "steps-normal-select", Bind: state.Bind(state.New("steps-normal-current", 1.0)), Items: normalStepsItems()})},
		{ID: "steps-dot", Title: "点状步骤", Description: "适合以简洁节点表达进度的流程。", Wide: true, Content: steps.New(steps.Props{ID: "steps-normal-dot", Type: steps.Dot, Current: option.Some(1.0), Items: normalStepsItems()})},
		{ID: "steps-inline", Title: "内联与提示", Description: "紧凑排列，悬停节点可查看详细说明。", Wide: true, Content: steps.New(steps.Props{ID: "steps-normal-inline", Type: steps.Inline, Current: option.Some(1.0), Items: normalStepsItems()})},
		{ID: "steps-navigation", Title: "导航步骤", Description: "用箭头连接分段流程，并适应较窄的屏幕。", Wide: true, Content: steps.New(steps.Props{ID: "steps-normal-navigation", Type: steps.Navigation, Current: option.Some(1.0), Items: normalStepsItems()})},
		{ID: "steps-panel", Title: "面板与百分比", Description: "以面板展示步骤，并标明当前环节的完成比例。", Wide: true, Content: steps.New(steps.Props{ID: "steps-normal-panel", Type: steps.Panel, Current: option.Some(1.0), Percent: option.Some(68.0), Items: normalStepsItems()})},
	}
}
