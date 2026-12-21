package notificationdemo

const NotificationExample = `notices := notification.NewRef("page-notices")
antgo.Group(
    notification.NewHolder(notification.HolderProps{Ref: notices}),
    button.New(button.Props{
        OnClick: event.Do[button.Click](notices.Success(notification.Args{
            Title: content.Text("保存成功"),
            Description: content.Text("修改已保存，可以继续编辑。"),
        })),
    }, antgo.Text("显示通知")),
)`
