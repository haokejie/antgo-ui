package resultdemo

const resultExample = `result.New(result.Props{
    Status: result.Success,
    Title: content.Text("提交成功"),
    SubTitle: content.Text("可以继续查看详情。"),
    Extra: content.View(button.New(button.Props{}, antgo.Text("查看详情"))),
}, antgo.Text("业务说明支持普通 Go / templ 内容。"))`
