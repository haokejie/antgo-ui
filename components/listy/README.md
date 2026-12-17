# Listy

`listy.New(Props[T])` 提供普通、分组、虚拟列表及 sticky 分组标题。默认使用普通列表；`Virtual` 未给时继承 Provider，再缺省为 `false`。`Height` 控制滚动窗口，虚拟行高从实际节点测量，初始估算来自主题。

```go
view := listy.New(listy.Props[Record]{
    Ref: listy.NewRef("records"),
    Items: records,
    RowKey: "id",
    Height: option.Some(240.0),
    Virtual: option.Some(true),
    ItemRender: func(ctx context.Context, item Record, index int) (content.Node, error) {
        role, _ := listy.ContentRole(ctx)
        return content.View(input.New(input.Props{
            ID: role.PhysicalOwner + "-note",
            DefaultValue: option.Some(item.Name),
        })), nil
    },
})
```

`RowKey` 必需，可为 JSON 字段名、`func(T) any` 或 `func(T, int) any`，返回字符串或安全有限数字。缺失、重复及原 tagged key 的数字/字符串冲突明确报错，不用索引代替业务 key。`RowKey` 和 `ItemRender` 的索引均对应原数组，分组后仍然如此。

虚拟列表可用 `ScrollWidth: option.Some(850.0)` 将内容宽度设为 850px。容器宽度较小时可以横向滚动，也可用 `Ref.ScrollTo(listy.ScrollOptions{Left: option.Some(120.0)})` 定位到指定列。默认启用行悬停效果，设置 `RowHoverable: option.Some(false)` 可关闭。

`Group[T]` 提供 `Key(T)` 与 `Title(ctx, groupKey, items)`。相同组可分散在原数组，组按首次出现顺序排列。`Sticky` 在普通列表使用原 CSS sticky；虚拟列表挂载独立的固定标题。

Go 内容按有限来源准备，工厂对每个实际物理角色执行一次，后续入窗仅挂载已准备的内容。`ContentRole` 提供逻辑 `Owner`、独立 `PhysicalOwner`、条目或组的 `Key`、原 `Index` 与 `Part`（`item`、`groupHeader`、`stickyHeader`）。标题的普通与固定角色应使用 `PhysicalOwner` 派生子控件 ID，避免同时出现时冲突。

虚拟行出窗会销毁真实子控件，重新入窗时非受控草稿恢复为声明初值；需要跨出窗保值时使用现有 `Bind`。Region 按稳定 ID 恢复当前窗口及仍可见的子控件状态，不把所有卸载行保存成另一份草稿缓存。

`Ref.ScrollTo()`、`ScrollTo(nil)`、数值及 `ScrollOptions` 分别保留原省略、null、scrollTop、key/groupKey 与位置分支。`Align` 为 `top`、`bottom` 或 `auto`；`Offset`、`Top`、`Left` 使用 `option.Value[float64]` 保留显式零。分组 sticky 的 key 定位沿原测量补偿标题高度。Ref 通过普通 `event.Action` 接入，不暴露第二个滚动状态。

`OnScroll` 使用真实滚动元素的 `event.DOMEvent`。公开语义为 `root`、`item`、`groupHeader`，支持局部样式、Resolver 与 `config.Listy` Provider。主题公开 `itemPaddingBlock`、`itemPaddingInline` 两个 token。
