package modaldemo

const ModalExample = `opened := state.New("dialog-open", false)
antgo.Group(
    button.New(button.Props{
        OnClick: event.Do[button.Click](state.Set(opened, true)),
    }, antgo.Text("打开对话框")),
    modal.New(modal.Props{
        Title: content.Text("编辑资料"), Bind: state.Bind(opened),
        OnOk: event.Do[event.DOMEvent](state.Set(opened, false)),
        OnCancel: event.Do[event.DOMEvent](state.Set(opened, false)),
    }, antgo.Text("由业务回调明确关闭对话框。")),
)`

const ModalMethodExample = `dialogs := modal.NewRef("page-dialogs")
antgo.Group(
    modal.NewHolder(modal.HolderProps{Ref: dialogs}),
    button.New(button.Props{
        OnClick: event.Do[button.Click](dialogs.Confirm(modal.MethodProps{
            Key: key.String("save"),
            Props: modal.Props{Title: content.Text("保存修改？")},
            Content: content.Text("确认后提交到 Go 端点。"),
            OnOk: saveEndpoint.Binding(),
        })),
    }, antgo.Text("保存")),
)

// OnOk HTTP 成功后关闭；失败清除 loading 并保留弹窗。
// 根级调用也返回可组合的 event.Command。
modal.Info(modal.MethodProps{Content: content.Text("操作说明")})`
