package collapsedemo

const CollapseExample = `collapse.New(collapse.Props{
    DefaultActiveKey: "overview",
    Items: []collapse.Item{
        {Key: key.String("overview"),
         Label: content.Text("项目概览"),
         Body: content.Text("这里显示展开后的内容。")},
        {Key: key.String("details"),
         Label: content.Text("详细信息"),
         Body: content.Text("点击标题展开或收起。")},
    },
})`
