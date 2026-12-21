package popoverdemo

const popoverExample = `open := state.New("card-open", false)
popover.New(popover.Props{
    Bind: state.Bind(open),
    Trigger: []string{"click"},
    Title: content.Text("操作说明"),
    Content: content.View(button.New(button.Props{
        OnClick: event.Do[button.Click](state.Set(open, false)),
    }, antgo.Text("关闭"))),
    RenderTrigger: element.HTML("button"),
    TriggerAttrs: templ.Attributes{"type": "button"},
}, antgo.Text("查看卡片"))`
