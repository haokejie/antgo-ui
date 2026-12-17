# Cascader

`New[K](Props[K])` 选择一个路径，`Multiple[K](MultipleProps[K])` 选择多个路径。单选的 `Value` / `DefaultValue` / `Bind` 分别使用 `option.Value[[]K]` 和 `state.Binding[[]K]`；多选使用对应的 `[][]K`。命名 `Form.Item` 提供同一个值来源，三种显式值声明互斥。

```go
path := state.New("project-path", []string{"project", "docs"})
cascader.New[string](cascader.Props[string]{
    ID: "project-picker",
    Bind: state.Bind(path),
    Options: []cascader.Option{{
        Value: "project", Label: content.Text("项目"),
        Children: []cascader.Option{{Value: "docs", Label: content.Text("文档")}},
    }},
})
```

`Option.Data` 接受原始 JSON object 或可序列化 DTO，并在组件创建时保存独立快照。`FieldNames` 映射 label / value / children；typed 字段只补充没有声明的原字段，重复声明报错。值接受字符串和有限安全数字；缺失值、显式 null、空路径保留各自的存在性。Go 标签使用 `Option.Label`，普通 JSON object 不能冒充 Go 内容来源。

`ShowSearch` 接受 bool 或 `SearchConfig`。Filter 的同步表达式 Value 为 `{inputValue, path, fieldNames}`，Sort 为 `{optionA, optionB, inputValue, fieldNames}`。`BindSearch`、`BindOpen` 分别绑定搜索字符串和打开状态，并与对应的受控属性互斥。`LoadData` 通知提供原始选项路径；加载后的 options 由业务通过现有 Region 更新，搜索不触发加载。

`OnChange` 的 `Change[K]` 保留无损 `Value` 和 `SelectedOptions`，其中 single 清除仍是 undefined。使用 `Path()` / `Paths()` 获取对应的 typed 路径；需要区分缺失项时使用 `value.Value.Lookup`。Search、Open、Clear 及实际输入框的 focus / blur / key 事件分别通知。

`Panel` / `MultiplePanel` 是独立面板，使用相同路径状态与选项规则，不创建 Select 输入框或 Ref。普通入口的 `NewRef` 提供 ID / RootID / InputID / Focus / Blur，操作实际 Select 输入框。

`OptionRender` 支持有限 Go / templ 内容。`ContentRole(ctx)` 提供 Owner、PhysicalOwner、Part、Path、Column、OptionIndex 和 Occurrence，用于给真实子控件分配身份；内容按物理来源准备一次。`PopupRender` 接收 Origin，最多采用一次。显示、搜索或 tag 的 Go 回调需要连续重算时，用 `NewRenderer(path, props, RendererConfig{Version: "v1"})` 注册显式 Query endpoint，并渲染其 `Cascader()`。Version 随捕获的业务来源变化；查询沿原 Math 状态与现有模型运行，不创建另一个选中值或打开状态。

普通入口复用真实 Select 的 BaseSelect 私有分支，Select 负责输入、浮层和未受控打开状态；路径、搜索、勾选、活动路径和加载状态共用固定上游的一份 hook State。普通入口同时消费 Select 与 Cascader 结构样式，Panel 仅消费 Cascader 样式。`Styles()` 用于静态资源接入，普通 Go 消费者无需 Node。

基准为 Ant Design 6.7.4 / `@rc-component/cascader` 1.26.0。规则源由 `tools/web/cascader-source.mjs` 从锁定包提取，SSR 和浏览器执行同一程序。组件覆盖和剩余验收以 `tests/conformance/coverage.json` 为准。
