# Message

`Success`、`Info`、`Warning`、`Error`、`Loading` 和 `Open` 返回 `event.Command`。参数接受字符串、`content.Node` 或 `Args`。静态调用使用 App 根配置；局部配置使用明确的 Holder：

```go
ref := message.NewRef("save-message")
holder := message.NewHolder(message.HolderProps{Ref: ref})
saved := ref.Success(message.Args{
    Key: key.String("save"), Content: content.Text("已保存"),
    Duration: option.Some[any](3),
})
```

把 `holder` 放在目标 Provider/Region 内，把 `saved` 作为事件动作使用。同 key 的 open 更新原提示。数字 `0` 与空字符串都是有效 key；`Destroy(key)` 关闭该提示，`Destroy()` 清空服务。默认显示三秒，悬停暂停，顶部为 8px，Stack 关闭。`Duration` 的 `0`、`false` 或 null 关闭自动消失；`Top` 接受数字或 CSS 长度字符串。

静态消息在第一次序列化动作时登记根出口；若首次 open 只来自后续 Go HTTP 回调，在页面中放置一次 `message.NewGlobalHolder()`。它与静态动作的登记共用去重规则。

真实 Go/templ 内容通过 `HolderProps.Sources` 声明，每项使用唯一 key，再以 `ref.OpenSource(key)` 打开。`ContentRole(ctx)` 提供 Holder、key 和 `content`/`icon` 角色；每个来源只准备一次。需要按请求生成内容时使用 `NewRenderer(path, props, RendererConfig{Version, Render})`，渲染 `renderer.Holder()`，通过 `renderer.Open(key, data)` 请求更新。浏览器支持 `Element.moveBefore` 时，同 key 更新会保留声明相同的独立文本 Input 节点。其他子控件按稳定 ID/Key 从快照恢复草稿。

`OnClick` 和 `OnClose` 使用类型化 `Click`/`Close`，保留真实提示的 key 与 type。`Click.Event` 是真实点击的 `event.DOMEvent` 快照，包含坐标、button 和修饰键。`OnClose` 可接续其它 Go 动作；Go 不构造 JavaScript Promise。`Destroy` 和 MaxCount 淘汰沿原服务规则移除提示，不触发自动关闭回调。
