package demos

import (
	"github.com/haokejie/antgo-ui/components/timeline"
	"github.com/haokejie/antgo-ui/content"
)

const TimelineExample = `timeline.New(timeline.Props{
    Items: []timeline.Item{
        {Title: content.Text("09:00"), Content: content.Text("提交申请")},
        {Title: content.Text("10:30"), Content: content.Text("审核通过"), Color: "green"},
        {Title: content.Text("办理中"), Content: content.Text("等待后续处理"), Loading: true},
    },
})`

func normalTimelineItems() []timeline.Item {
	return []timeline.Item{
		{Title: content.Text("09:00"), Content: content.Text("提交申请")},
		{Title: content.Text("10:30"), Content: content.Text("审核通过"), Color: "green"},
		{Title: content.Text("办理中"), Content: content.Text("等待后续处理"), Loading: true},
	}
}

func TimelineScenarios() []Scenario {
	return []Scenario{
		{ID: "timeline-basic", Title: "基本时间轴", Description: "按时间顺序展示事项，用颜色标记不同结果。", Wide: true, Content: timeline.New(timeline.Props{ID: "timeline-normal", Items: []timeline.Item{{Content: content.Text("提交申请")}, {Content: content.Text("审核通过"), Color: "green"}, {Content: content.Text("完成办理")}}})},
		{ID: "timeline-title", Title: "时间与内容", Description: "标题与说明分列展示，适合事件记录。", Wide: true, Content: timeline.New(timeline.Props{ID: "timeline-normal-title", Items: normalTimelineItems()})},
		{ID: "timeline-alternate", Title: "交替排列", Description: "在轨迹两侧交替展示事项。", Wide: true, Content: timeline.New(timeline.Props{ID: "timeline-normal-alternate", Mode: timeline.Alternate, Items: normalTimelineItems()})},
		{ID: "timeline-horizontal", Title: "横向时间轴", Description: "横向连接各个节点，窄屏时适应可用宽度。", Wide: true, Content: timeline.New(timeline.Props{ID: "timeline-normal-horizontal", Orientation: timeline.Horizontal, Items: normalTimelineItems()})},
		{ID: "timeline-reverse", Title: "倒序与加载状态", Description: "最新事项置前，加载图标标记正在进行的节点。", Wide: true, Content: timeline.New(timeline.Props{ID: "timeline-normal-reverse", Reverse: true, Items: normalTimelineItems()})},
	}
}
