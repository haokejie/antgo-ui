# App

`New(Props, ...children)` 为一段 Go 内容提供 Message、Notification 与 Modal 实例服务。每个 App 各有一个真实 Holder，复用三个组件已有的队列、请求、portal 和生命周期。

```go
surface := app.NewRef("project-app")
app.New(app.Props{Ref: surface},
    button.New(button.Props{
        OnClick: event.Do[button.Click](surface.Instance().Message.Success(message.Args{
            Content: content.Text("已保存"),
        })),
    }, antgo.Text("保存")),
)
```

`Ref.Instance()` 返回 `Instance{Message message.Ref, Notification notification.Ref, Modal modal.Ref}`，可在构造内容时组合三个服务的命令。`Current(ctx)` 返回最近一层 App 的同一组实例；没有外层 App 时返回错误。Ref 标识逻辑服务，不是 DOM ref，不提供聚焦方法。App 需要在页面中实际渲染，不能只构造 Ref 而省略 App。

```go
services, err := app.Current(ctx)
if err != nil {
    return event.Result{}, err
}
return event.Result{Commands: []event.Command{
    services.Message.Success(message.Args{
        Key: key.String("save"),
        Content: content.Text("HTTP 处理完成"),
    }),
}}, nil
```

从 App 内触发的真实 HTTP 端点会恢复该次调用的 App 上下文，因此端点里的 `Current` 与触发位置一致。已知有限的 Go 内容放在 `MessageSources`、`NotificationSources`、`ModalSources`，用相应 Ref 的 `OpenSource(key)` 打开。这些来源由 App 已有的 Holder 渲染，不需要额外声明同 Ref 的 Holder。

`Message` 与 `Notification` 分别接收 `*MessageConfig`、`*NotificationConfig`。嵌套 App 对两个配置逐字段浅合并：未设置的字段继承父 App，显式零值和 false 按值覆盖。`ClassNames` / `Styles` 为 nil 时继承父 App 的字典，非 nil 字典整体替换，空字典可清除继承值。`Undefined` 可按允许的原生字段名显式清除父值。具体 duration、stack、位置、可关闭与自动暂停行为由对应服务解释。

App 继承声明位置的 Provider、locale、主题与 RTL；服务不切回根级静态配置。`Class`、`RootClass`、`PrefixCls` 与 `Style` 作用于 App 展示容器。`Component` 省略时是 div，可用支持的标签名替换，设为 false 时不生成展示容器；逻辑 Ref、最近层上下文与三个服务仍有效，容器样式没有可应用的展示节点。

同 Key 更新由原服务处理；`Ref.Instance()` 与 `Current(ctx)` 不创建第二套队列。同身份 App 跨 Region 刷新时，已打开服务与稳定身份的 Go 子组件草稿沿原有恢复机制保留。实际移除 App 会销毁三服务及其内容；重新挂载的 App 从新实例开始。动态 HTML 更新的物理 DOM 节点保持能力仍取决于共享内容运行时。

三个 `Sources` 入口接收有限声明；App 的持续服务端 Renderer 组合入口尚未提供。zeroRuntime 使用 `app.Styles()` 引入 App 结构样式，三个反馈服务的静态样式仍遵循各自的入口。
