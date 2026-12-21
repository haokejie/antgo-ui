package appdemo

const AppExample = `surface := app.NewRef("project-app")
app.New(app.Props{Ref: surface},
    button.New(button.Props{
        OnClick: event.Do[button.Click](surface.Instance().Message.Success(message.Args{
            Content: content.Text("已保存"),
        })),
    }, antgo.Text("保存")),
)

// Go 内容和 HTTP 端点均可取得最近一层 App。
services, err := app.Current(ctx)
if err != nil { return err }
services.Notification.Info(notification.Args{Title: content.Text("项目动态")})`
