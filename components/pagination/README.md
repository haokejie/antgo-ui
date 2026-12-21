# Pagination

`New(Props)` 的普通分页、`DefaultCurrent` / `DefaultPageSize` 和两个 `Bind` 在浏览器本地更新，保留现有 Select 和业务节点。`Current` / `PageSize` 使用 `option.Value[float64]` 保留省略、null 与 0 的区别；绑定要求非空有限数字。`OnChange`、`OnShowSizeChange` 接收 `Change{Current, PageSize}`，尺寸变化先回调原 current 的 `OnShowSizeChange`，再回调新 current 的 `OnChange`。后者还提供 `RecommendPage`，指向新分页中包含原页首条记录的页码。它不改变 `Current`。普通翻页和 `OnShowSizeChange` 的 `RecommendPage` 为 nil。

`ShowSizeChanger` 接受 bool 或 `SizeChangerConfig{SelectProps: ...}`，后者复用完整真实 Select。分页按照原生优先级覆盖 value、size、onChange 的父调用顺序和组合 class；用户事件随后执行。`SelectProps.ID` / `Ref` 保留，未指定时使用分页 ID 加 `-size`。原生 `SelectPrefixCls` 已无实际消费者，因此兼容声明不改变真实 Select 前缀；使用 `SelectProps.PrefixCls` 自定义 Select。

用 `Components: pagination.Components{SizeChanger: renderSize}` 替换尺寸控件。`renderSize` 的类型为 `func(pagination.SizeChangerInfo) templ.Component`。`Value`、`Options` 和 `Disabled` 提供渲染时的页大小、选项与禁用状态。原生 input 或 select 转发 `info.Attributes` 即可同步值，自定义按钮可组合 `info.OnChange(20)` 和 `info.ValueText()`。`Table` 的 `PaginationConfig.Components` 使用相同接口。两个示例见 `/components/pagination?fixtures=1&example=pagination-size`。

快速跳转和 simple 模式使用原生裸 input。`SimpleConfig.ReadOnly` 可设只读；`QuickJumperConfig.GoButton` 可以是 Go 内容。`ItemRenderInfo.Original` 延迟采用且只执行一次。自定义控件通过 `info.Render(renderer, ...)` 或转发 `info.Attributes` 接收分页的无障碍属性。页码、跳页和前后翻页的焦点在内部控件上。默认页码支持 Enter 和空格，当前页标记 `aria-current="page"`，禁用项不进入 Tab 顺序。

`ItemRender` / `ShowTotal` 的 Go 函数不会在浏览器执行。固定受控声明可使用这两个 Props 回调，并由调用者用 Region 更新；本地或绑定值需要显式 `NewRenderer(path, props, RendererConfig)` 注册不可变来源，然后用 `mux.Handle(r.Path(), app.EventHandler(r))` 注册 endpoint、用 `r.Pagination()` 渲染。每次翻页以现有 Query 请求重新渲染 Region，旧内容保留并标记 `aria-busy`，完成后保留稳定逻辑身份及输入草稿、焦点和选区，实际 DOM 节点随 HTTP Region 更新替换。`RendererConfig.Version` 标明来源版本，`Ref` 必须稳定。

声明的有限 Go 图标和按钮内容在服务端准备一次，浏览器移动现有内容；销毁后仅从这份静态声明重新挂载，不重复执行 Go 回调。主题与 root/item semantic 使用现有单一样式程序。原生没有 `Minimal` 属性，使用 `ShowLessItems` 或 `Simple`。

Provider 的 `SizeChanger` 可配置浮层容器和宽度。自定义全局 screenLG/screenSM 的结构样式重编和外部模型越出原有选项时扩充列表仍未支持。非有限尺寸选项及非有限数字回调受现有 Go Select/事件数字 codec 限制，明确报错。
