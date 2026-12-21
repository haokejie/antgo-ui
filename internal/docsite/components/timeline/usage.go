package timelinedemo

const TimelineExample = `timeline.New(timeline.Props{
    Items: []timeline.Item{
        {Title: content.Text("09:00"), Content: content.Text("提交申请")},
        {Title: content.Text("10:30"), Content: content.Text("审核通过"), Color: "green"},
        {Title: content.Text("办理中"), Content: content.Text("等待后续处理"), Loading: true},
    },
})`
