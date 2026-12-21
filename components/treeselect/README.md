# TreeSelect

`New[T](Props[T])` 使用业务值类型：单选可用 `string` 或 `*string`，多选使用 `[]string`；`LabelInValue` 使用带 `value`、`label` 字段的 DTO。`Value`、`DefaultValue`、`Bind` 互斥，命名 `Form.Item` 可直接提供字段来源。

```go
treeselect.New[*string](treeselect.Props[*string]{
    ID: "project-picker",
    TreeData: []treeselect.Node{{
        Value: "project", Title: content.Text("项目"),
        Children: []treeselect.Node{{Value: "guide", Title: content.Text("使用指南")}},
    }},
    ShowSearch: treeselect.SearchConfig{TreeNodeFilterProp: option.Some("title")},
    AllowClear: true,
})
```

`Node.Data` 保存原始业务对象，`FieldNames` 映射标签、值与子节点字段。`TreeDataSimpleMode` 可从 `id` / `pId` 平铺数据构造树。搜索无匹配时显示空状态，改为命中词后恢复结果及祖先节点；清空搜索恢复完整树。

`Multiple` 直接选择多个节点；`TreeCheckable` 启用级联勾选，`ShowCheckedStrategy` 控制输出父项、子项或全部节点。`TreeCheckStrictly` 使用严格勾选及标签值。展开和加载 keys 通过独立的 `Keys` / `BindKeys` 声明，不与业务值混用。`LoadData` 经显式 HTTP endpoint 通知业务，节点数据由 Region 更新。

标题、图标和标签接受 Go 内容。需要随状态持续重算的 `TreeTitleRender` / `TagRender` 使用 `NewRenderer`，注册其显式查询 endpoint 并渲染 `TreeSelect()`；`Version` 随捕获的业务来源更新。`Ref` 操作真实输入和树；`ScrollTo` 的数字参数表示像素位置，`ScrollConfig` 可按 key / index 定位。

组件复用真实 Select BaseSelect 与 Tree，SSR 和浏览器共用固定上游规则。`Provider.TreeSelect` 支持 variant、switcherIcon 和十三个语义部位；主题使用七个 TreeSelect token。资源生成步骤见[安装说明](../../README.md#安装)。

正常演示与 Go 用法在 `/components/tree-select`。完整 API、组合和最终验收的剩余范围见 `tests/conformance/coverage.json`。
