# Modal

`New(Props, ...children)` 渲染受控普通 Modal。`Open` 与 `Bind` 互斥，没有 `DefaultOpen`。OK、Cancel、close、mask 和 Escape 只发送回调，不隐式写入 Bind；调用者用自己的事件动作关闭模型，允许先校验或等待服务端。

`RenderMode` 省略时继承，Auto 优先由浏览器挂载弹层。Server 在完整页面中为初始打开的弹窗输出可见面板。弹窗挂载后由浏览器接管定位、焦点和动画。

`Title`、`Body`、`Footer` 等接收 Go `content.Node`；children 追加到 Body 后。Footer 省略时使用真实 Cancel/OK Button；`content.Null()` 隐藏整个 footer，false 和 0 保留原生 footer 容器。`FooterRender` 可惰性采用一次 `Origin`，或调用无参数的 `OkBtn()` / `CancelBtn()` 声明真实 Button。`ModalRender` 的 `Origin` 是真实 container；未采用时不执行其标题、正文和页脚业务内容。

确定按钮先调用 Modal 的 `OnOk`，再调用 `OkButtonProps.OnClick`。Cancel 始终先调用 Modal 的 `OnCancel`，再调用 `CancelButtonProps.OnClick`。`ConfirmLoading` 阻断内建 Cancel，但不阻断用户 CancelButton 的 callback。OK 的 loading 交由真实 Button 控制；用 `OkButtonLoading: &button.LoadingConfig{Active:false}` 保留显式 false 覆盖。

Width 默认 520，支持数字、CSS 字符串，以及 xs/sm/md/lg/xl/xxl/xxxl 的 map；响应宽度使用原生 CSS 变量接力。MousePosition 省略时使用原生最近 100ms 的 document capture click；显式 `{0,0}` 不设动画原点。GetContainer 支持 false、selector 或 container.Ref；false 在 source 相邻位置渲染，其他形式使用真实 portal。

公开 semantic 为 root/header/body/footer/container/title/wrapper/mask/close。普通 Style 属于 role=dialog；RootStyle 和 semantic.root 属于外层 portal root。Mask 点击通过 wrapper 的真实 mousedown/click 判定。focus trap 仅在 wrapper 实际 computed position=fixed 且打开时启用；完成进入动画才聚焦 panel，完成退出且有 mask 时才按配置恢复触发焦点。zoom/fade 沿共享 CSSMotion 的真实 end 事件结束，没有 Drawer deadline。

## 实例服务

`Info`、`Success`、`Error`、`Warning`、`Confirm` 返回根级实例命令，可直接放进 `event.Do`。局部使用 `NewRef` 与 `NewHolder(HolderProps{Ref: ref})`，再调用对应的 `ref.Info` 等方法。实例继续由真实 Modal 与 Button 渲染，使用同一套 portal、焦点、滚动锁和动画。

```go
dialogs := modal.NewRef("page-dialogs")
antgo.Group(
    modal.NewHolder(modal.HolderProps{Ref: dialogs}),
    button.New(button.Props{
        OnClick: event.Do[button.Click](dialogs.Confirm(modal.MethodProps{
            Key: key.String("save"),
            Props: modal.Props{Title: content.Text("保存修改？")},
            Content: content.Text("确认后提交到 Go 服务。"),
            OnOk: saveEndpoint.Binding(),
        })),
    }, antgo.Text("保存")),
)
```

`MethodProps` 嵌入普通 `Props`，追加 `Key`、`Type`、`Content`、`Icon`、`OkCancel`、`AutoFocusButton` 和实例回调。实例拥有打开状态，不能同时设置普通 `Open` 或 `Bind`。标题使用 `Props.Title`，正文使用 `Content`；`Content`、标题、图标及自定义页脚可声明真实 Go 内容。五种方法的默认宽度为 416，关闭按钮和遮罩关闭默认禁用；`OkCancel` 省略时只有 Confirm 显示取消按钮。默认自动聚焦确定按钮，`AutoFocusButton: option.Null[string]()` 关闭该自动聚焦。

`OnOk`、`OnCancel` 为 `event.Binding[MethodAction]`，回调数据包含原始 `Key` 和真实 DOM `Event`。确定、取消按钮等待实际 HTTP：成功后关闭；请求失败清除 loading 并保留当前实例。关闭图标、Escape 等原生取消入口按原 Hook 的直接关闭流程发送取消回调。`AfterClose` 为 `event.Binding[MethodClose]`，退出动画结束后接收实例 `Key`。Go 回调不模拟 JavaScript 的 `close` 函数参数。

`ref.Update(key, full MethodProps)` 提交该 Key 的完整新声明；`ref.Destroy(key)` 销毁指定实例，省略 Key 销毁本 Holder 全部实例；一次调用最多传一个 Key。根级 `Destroy` 只操作根级服务；`DestroyAll()` 广播销毁当前页面所有已挂载 Holder 的实例。多个实例可以同时存在。`Sources` 保存有限的 Go 内容声明，使用 `ref.OpenSource(key)` 打开；同 Key 再打开来源继续使用对应实例。

需要服务端按数据生成新声明时，使用 `NewMethodRenderer(path, HolderProps, MethodRendererConfig{Version, Render})`，注册 `renderer.ServeHTTP`，渲染 `renderer.Holder()`，通过 `renderer.Open(key, data)` 发起真实请求。Render 接收 `MethodRenderInfo{Key, Data}` 并返回 `MethodProps`。稳定 ID/Key 的绑定模型与草稿可随内容更新恢复；动态 HTML 替换不承诺保持任意物理 DOM 节点。`ContentRole(ctx)` 提供实际 Modal owner 与内容角色；`MethodContentOwner(holderID, key)` 提供条目的稳定内容身份，可据此为跨版本的 Go 子组件和模型派生 ID。

局部 Holder 继承其 Provider；根级方法使用根级配置。Provider.Modal 的 `InfoIcon`、`SuccessIcon`、`ErrorIcon`、`WarningIcon` 可覆盖默认类型图标。实例 `Icon` 省略时使用对应默认值，显式 null/false 隐藏图标。`styles.body` 与 `classNames.body` 应用于 Confirm 的正文内容；Confirm 子样式独立于普通 Modal，继续使用既有 Modal token。

`components/app` 可组合本服务与 Message、Notification；`app.Current(ctx)` 与 `app.Ref.Instance()` 返回的 `Instance.Modal` 使用 App 内同一个 Holder，有限 Go 内容通过 App 的 `ModalSources` 声明。Provider 对象形式完整 Button Props 仍等待中立声明 codec；任意主题断点修改结构 media 也尚未接入动态重编。
