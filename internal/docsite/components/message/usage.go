package messagedemo

const MessageExample = `button.New(button.Props{
    OnClick: event.Do[button.Click](message.Success("保存成功")),
}, antgo.Text("显示全局提示"))

// 局部 Holder 可独立配置，也支持有限 Go 内容与显式 Renderer。
feedback := message.NewRef("page-feedback")
message.NewHolder(message.HolderProps{Ref: feedback})
feedback.Loading(message.Args{
    Key: key.String("save"), Content: content.Text("正在保存…"),
    Duration: option.Some[any](0),
})
feedback.Success(message.Args{Key: key.String("save"), Content: content.Text("保存完成")})`
