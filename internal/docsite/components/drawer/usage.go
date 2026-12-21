package drawerdemo

const DrawerExample = `opened := state.New("detail-open", false)
antgo.Group(
    button.New(button.Props{
        OnClick: event.Do[button.Click](state.Set(opened, true)),
    }, antgo.Text("查看详情")),
    drawer.New(drawer.Props{
        Title: content.Text("详情"), Bind: state.Bind(opened),
        OnClose: event.Do[drawer.Close](state.Set(opened, false)),
    }, antgo.Text("面板中的 Go 内容")),
)`
