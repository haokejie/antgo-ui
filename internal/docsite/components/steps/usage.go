package stepsdemo

const StepsExample = `steps.New(steps.Props{
    Current: option.Some(1.0),
    Items: []steps.Item{
        {Title: content.Text("提交申请"), Content: content.Text("填写必要信息")},
        {Title: content.Text("审核中"), Content: content.Text("等待审核结果")},
        {Title: content.Text("完成")},
    },
})`
