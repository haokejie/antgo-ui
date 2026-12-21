package popconfirmdemo

const PopconfirmExample = `popconfirm.New(popconfirm.Props{
    Title: content.Text("确定删除这条记录？"),
    Description: content.Text("请确认后继续。"),
    RenderTrigger: element.HTML("button"),
    TriggerAttrs: templ.Attributes{"type": "button"},
    OnConfirm: confirmed.Binding(),
}, antgo.Text("删除"))`
