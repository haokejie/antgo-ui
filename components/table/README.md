# Table

`table.New[T](table.Props[T])` 渲染真实 HTML table。提供递归分组表头、DataIndex、排序、筛选、分页、checkbox/radio 行选择、固定列、横纵滚动、展开行、树数据、当前可见行 Go 内容及显式 Renderer。行数据在组件声明时编码为快照；默认行键为 `record.key`，也可用 `RowKey` 字段名或 `func(T) any` 指定。键必须是 string 或安全有限 number，保留两者的身份，缺少或重复键直接报错，不以行号代替。

```go
type Record struct {
    Key  string `json:"key"`
    Name string `json:"name"`
}
view := table.New(table.Props[Record]{
    ID: "people",
    RenderMode: antgo.Auto,
    DataSource: []Record{{Key: "a", Name: "Alpha"}},
    Columns: []table.Column[Record]{
        {Key: "name", DataIndex: "name", Title: content.Text("姓名")},
    },
    Pagination: false,
})
```

## 首屏与数据来源

省略 `RenderMode` 时继承应用、页面或 Provider。显式传入 `antgo.Auto` 可恢复自动策略。普通数据少于 100 行且未开启虚拟滚动时，由 Go 输出当前页。达到 100 行或启用 Virtual 时，优先使用浏览器。

- `antgo.Browser` 保留表头、分页和数据配置，挂载时由浏览器生成表体。普通文本列和本地排序、筛选、分页可直接使用。虚拟滚动按可见窗口创建行。
- `antgo.Server` 适合需要首屏可读的表格。列 Render、行或单元格回调、响应式列、行选择、展开、自定义结构、标题、页脚、汇总或 Renderer 都需要 Go 参与。Auto 和继承的 Browser 偏好会选择 Server，组件显式指定 Browser 时返回错误。
- 两种实现都需要序列化本地交互使用的数据。虚拟滚动减少 DOM 数量，无法减少需要传输的记录。数据量过大时，先在业务服务端按权限、排序和分页条件查询，设置受控分页和总数，翻页时用业务端点更新区域。不要向客户端传递未授权字段。

### 数据快照与刷新

`table.New` 和 `table.NewRenderer` 在创建时记录 DataSource。此后修改原切片或其中的 map 不会改变已经创建的表格。每次渲染都向 Go 回调提供当前请求独立的数据，重复渲染不会把数据写回原切片。

复用相同的组件声明时，浏览器模式可复用固定字段行键的编码结果。行键函数、依赖 Provider 的自定义行键、选择和展开状态仍按实际配置处理。需要显示新的查询结果时，用新数据创建表格并替换对应的 Region。不同用户之间只复用允许共享的内容。

## 列与交互

`DataIndex` 接受 string、number 或保留数字索引的路径，如 `[]any{"items", 0, "name"}`。无 Render 时沿原 cell getter 显示字符串、数字和可显示的数组内容；顶层对象按原件留空，可由 Go Render 明确显示，数组内的普通对象按原件报错。`Column.Render(ctx, value, record, index)` 只为当前可见行执行，value 是无损 `value.Value`；树数据的 index 保留同级 source 位置。`Title`、`Footer` 同样只收到当前页记录。

`Column.ShouldCellUpdate` 使用同步布尔表达式比较 `record` 与上一次显示的 `prevRecord`。行列键保持稳定且表达式返回 false 时可保留单元格内容。受管控件的声明变化仍遵循正常卸载和挂载流程。

`Column.SortIcon` 接收 `func(table.SortOrder) content.Node`，按 `table.NoSort`、`table.Ascend` 和 `table.Descend` 返回三种图标。每个可见表头为每种状态分别准备一次内容，排序切换沿用表头的键盘、提示和 `aria-sort` 行为。`PaginationConfig.Components.SizeChanger` 则可替换每页条数控件，使用方式见 [Pagination](../pagination/README.md)。

需要翻页、排序或过滤后重新运行 Go Render/Title/Footer 时，使用 `NewRenderer(path, props, RendererConfig[T]{Version: "v1"})`，通过 `app.EventHandler` 注册该 handler，并渲染 `renderer.Table()`。每次有效页面变化是实际 Query/Region；不执行隐藏页 Go 回调。`ContentRole(ctx)` 提供 Owner、RowKey、ColumnKey、Part、RowIndex、Indent，可从行列稳定身份派生子 Input 的 ID/Key。当前同页的 Region 更新恢复子控件草稿；已经卸载页面的草稿不作为 Table 模型保存。连续版本变更需更新 Version。

浏览器支持 `Element.moveBefore` 时，Table 自有 Renderer 更新会保留仍在同一内容位置且声明相同的独立文本 Input。输入法组字可继续，已发出的空确认或已有模型赋值也可沿原请求提交。滚出虚拟窗口导致输入框卸载时会取消该控件的请求。

`Sorter` 使用同步表达式，Value 为 `{record1, record2, sortOrder}`，返回有限 number。`OnFilter` 的 Value 为 `{value, record}`。过滤值支持 string、number、boolean；`FilteredValue` 和 `SortOrder` 保留显式受控声明，清空与未指定分别表达。`OnChange` 的 `Extra.CurrentDataSource` 使用 `value.Value` 保留递归树记录，调用 `Extra.Rows()` 解码为 `[]T`；Pagination、Sorter、Filters 中的动态对象使用 `value.Value` 保留字段 presence，可 Decode 到便利类型或 Lookup 检查某字段是否存在。

`Pagination=nil` 启用默认分页，`false` 关闭，`PaginationConfig` 保留 Current/PageSize 的默认、受控和 Bind 来源。`Placement` 接受位置数组，顶部和底部各取第一个匹配项。例如 `[]string{"topStart", "bottomEnd"}` 在表格上下各显示一个同步分页器。空数组或仅含 none 时隐藏控件并保留数据分页。仅当 `Placement` 为 nil 时才读取上游已弃用的 `Position` 列表，例如 `[]string{"topLeft", "bottomRight"}`。两者都未设置时默认在底部末端显示。表内使用真实 Pagination。改变每页条数时，`PaginationConfig.OnChange` 的 `RecommendPage` 指出包含原页首条记录的建议页码。Filter 重置页码和分页回调次序由原 hooks 决定。`Selection[K]` 的 SelectedRowKeys/DefaultSelectedRowKeys/Bind 互斥，Disabled 表达式接收 `{record}`。SelectedRows 使用 `value.Value`，未知已选键对应的 undefined 记录不会伪造为业务零值。

Table 与已有 Table Provider 合并 13 个语义部位，header/body/pagination 别名沿统一规则转到各自 wrapper/root。实际 wrapper 和 inner table 都承载 Table 主题变量；内部 Spin、Pagination、Checkbox、Dropdown、Button 使用真实公共原语。

`Column.FilterMode` 支持 FilterMenu 与 FilterTree。默认面板使用真实 Menu、Tree、Input、Checkbox/Radio、Button 与 Empty；FilterMultiple=false 使用 Radio 或树形严格勾选。FilterSearch 可为 bool 或纯 expr.Expression，表达式 Value 为 `{input, record}`；自定义菜单和树搜索均收到原始输入，保留大小写和首尾空格。搜索沿同一个原 FilterDropdown 计划执行，不逐键请求 Go。 筛选浮层和子菜单使用当前主题的 Table 变量。nil Filters 省略默认入口，显式空数组保留入口与 Empty。

`FilterOnClose` 默认 true；显式 false 只在确认后应用草稿。`Filtered` 只控制活动图标。`FilterDropdown`/`FilterIcon` 接受静态 content.Node，`RenderFilterDropdown(ctx, FilterDropdownProps)`/`RenderFilterIcon(ctx, filtered)` 在显式 NewRenderer 中读取实时状态。面板 Props 提供 PrefixCls、SelectedKeys（value.Value）、Filters、Visible 与 FilterRef，回调不提供 Origin。Go 内容只在原面板/图标位置采用，不创建另一份筛选 store。

`FilterRef.SetSearchText(binding)` 在执行动作时读取绑定的字符串，空字符串会清空草稿。自定义筛选输入框可以绑定到同一模型，按回车或点击搜索时依次执行 `SetSearchText` 和 `Confirm`，无需每次输入都重绘表格。

`FilterRef.SetSelectedKeys(keys)` 接受 string/安全有限 number 数组；Confirm 默认 closeDropdown=true，ClearFilters 默认 confirm=false/closeDropdown=false，可用 FilterConfirmOptions/FilterResetOptions 显式覆盖。FilterResetToDefaultFilteredValue=true 时，不确认的重置恢复默认草稿；ClearFilters(confirm=true) 应用空结果，保持打开的面板随后按原 effect 与新应用值同步。Close 只关闭自定义面板，不隐式确认。`Ref.Filter(columnKey)` 可供独立 Go 端点返回同样的动作。Column.FilterDropdownProps 使用 FilterDropdownConfig 的 Props 复用真实 Dropdown，OnOpenChange 单独接收 bool；表格拥有触发身份与原内容，不能覆盖其保留项。

未声明 size 时，表格使用默认的大间距。

`Column.Width` / `Selection.ColumnWidth` / `Expandable.ColumnWidth` 接受 number（px）或 CSS 长度 string；`Fixed` 接受 bool 或 `FixStart`、`FixEnd`、`FixLeft`、`FixRight`。`Scroll: &table.ScrollConfig{X: 1000, Y: 220}` 启用横向和固定表头纵向滚动。局部 Scroll 对象整体替换 Provider，空对象也会覆盖；表头和正文同步使用源滚动规则，实际列宽在浏览器按原测量更新。

`Expandable[T,K]` 的 `ExpandedRowKeys`、`DefaultExpandedRowKeys` 与 `Bind` 保留未指定、null 与空数组，`DefaultExpandAllRows` 沿源默认规则。`RowExpandable` 表达式接收 `{record}`。`ExpandedRowRender(ctx, record, index, indent, expanded)` 仅为源计划已经挂载的展开行执行；连续请求需要 Renderer。收起后真实详情行保持挂载并隐藏，重开保留子 Input 草稿；离页卸载后不建立离页内容缓存。`OnExpand` 的 `Record` 是无损 `value.Value`，调用 `Row()` 获取 T；随后才发布 `OnExpandedRowsChange`。

在详情行模式下用 `ShowExpandAll: true` 显示表头的全部展开按钮。点击时只切换本页允许展开的行，并保留其它页已有的展开键。先触发 `OnExpandAll`，参数为展开后的布尔状态，再触发 `OnExpandedRowsChange`。静态 `ColumnTitle` 会取代该按钮。需要保留按钮并添加标题时，使用 `RenderColumnTitle(ctx, icon)`，其 `icon` 可采用一次。

树数据使用 `ChildrenColumnName`（默认 `children`）递归读取，父级分页后只展开相应子行。显式空 children 数组保留其上游 truthy 语义，叶节点通常使用 `json:",omitempty"` 省略该字段。所有层级行键须唯一；Go 回调可直接使用含递归 Children 的 T，事件投影通过 `value.Value` 编码，避免递归类型的事件 schema 限制。

`Summary func(context.Context, []T) (table.Summary, error)` 接收排序、筛选及分页之后的本页记录，返回真实 `tfoot` 中的汇总行。它与 Table 外层的 `Footer` 分开；`OnChange.Extra.CurrentDataSource` 则是分页前的筛选排序结果。需要本页合计随交互更新时，仍使用显式 `NewRenderer`，不预先执行隐藏页的 Go 回调。

```go
Summary: func(ctx context.Context, pageRows []Report) (table.Summary, error) {
    income, expense := 0, 0
    for _, row := range pageRows { income += row.Income; expense += row.Expense }
    return table.Summary{Rows: []table.SummaryRow{{Key: key.String("totals"), Cells: []table.SummaryCell{
        {Index: 0, ColSpan: option.Some(2), Content: content.Text("本页合计")},
        {Index: 2, Align: "right", Content: content.Text(fmt.Sprint(income))},
        {Index: 3, Align: "right", Content: content.Text(fmt.Sprint(expense))},
    }}}}, nil
},
```

`Summary.Fixed` 省略或 false 使用普通汇总，true 或 `SummaryBottom` 表示底部，`SummaryTop` 表示顶部；固定位置遵循原 fixed-header/sticky 条件，设置 `Scroll.Y` 或开启 `Sticky` 后生效。`SummaryRow` 支持稳定 Key、Class、Style、Attrs 和真实 tr 的 `OnClick`；事件直接使用 `event.DOMEvent`。`SummaryCell.Index` 指向最终 leaf 列，包含选择列和展开列。ColSpan、RowSpan 用 `option.Value[int]` 保留省略与零；固定边界、合并跨度和末尾滚动条补列由原 SummaryCell 计算，不手写 sticky 偏移。

汇总单元格的 Content 可包含真实 Go 组件。整体 Summary 回调的 `ContentRole` 为 `Part="summary"`；实际 Cell Content 渲染时为 `Part="summary-cell"`，并提供 RowIndex、行内声明序号 CellIndex、对应最终列的 ColumnKey 和稳定 PhysicalOwner。交互内容应在实际 Cell 的 context 内创建，以 PhysicalOwner 派生 ID/模型，行 Key 稳定时继续恢复草稿；HTTP Renderer 与 Region 沿已有内容生命周期处理。

`Sticky: true` 启用粘性表头与底部横向滚动条；它不要求 `Scroll.Y`。需要偏移或局部视口时，使用 `table.StickyConfig`：

```go
Sticky: table.StickyConfig{
    OffsetHeader: option.Some(72.0),
    OffsetSummary: option.Some(16.0),
    OffsetScroll: option.Some(0.0),
    Container: container.Window(),
},
Scroll: &table.ScrollConfig{X: 1200},
```

三个偏移字段接受有限安全数值，保留显式零和负值，null 会报错。`Container` 默认 window，也可用 `container.Element("report-scroll")` 指定滚动条计算可见范围的容器；该容器需要真实存在。表头和汇总仍由 CSS 跟随最近的滚动祖先，因此局部滚动应在相应祖先设置 `overflow:auto`；窗口滚动时避免额外的 overflow 滚动祖先。容器解析为 null 时沿原规则使用 window。

横向滚动继续同步正文、表头、固定 Summary 和底部滚动条；鼠标可拖动原滚动条，触屏直接滑动正文。滚动条仅在表格宽于视口、且表格与配置视口相交时显示，其尺寸遵循实际系统滚动条测量。卸载时清理滚动、拖动、resize 与 RAF 监听。带 Go 内容的 Sticky 表格复用同一显式 Renderer 和 Table 状态。

列的 `Hidden` 隐藏整列；`ColSpan`、`RowSpan` 声明表头跨度。正文合并通过 `Column.OnCell(ctx, record, index) (table.CellProps, error)` 返回对应跨度，普通正文零跨度不输出该单元格，也不执行其 Go Render。隐藏列同样不执行 Render。`RowScope: "row"` 或 `"rowgroup"` 将正文单元格渲染为带 scope 的 th。固定列内合并仍按原 Cell 的起止列边界处理，跨列的固定范围应在声明中保持一致。

`OnCell` 与 `OnHeaderCell(ctx, column)` 返回的 `CellProps` 支持 Class、Style、Attrs、OnClick、Events，以及 ColSpan/RowSpan；`OnRow(ctx, record, index)` 与 `OnHeaderRow(ctx, columns, index)` 返回相应 `RowProps`。Attrs 支持原生标量属性和显式 id，保留 title、aria 等语义，不能覆盖内部保留的 `data-antgo-*`。`OnClick` 和 `Events` 使用真实 td/th/tr 的 `event.DOMEvent`，`CurrentTargetID` 来自实际监听元素。启用 `ExpandRowByClick` 时，原展开回调先于 OnRow.OnClick；单元格事件按真实 DOM 冒泡。

`RowClassName` 接受字符串，或 `func(context.Context, T, index, indent int) (string, error)`。行、单元格与语义样式按原源合并；表头行最终 Class/Style 由 header 语义覆盖，OnHeaderRow 的其它原生属性和事件保留。树表中 OnCell 的 index 为 flatData 位置，Render 的 index 为对应 renderIndex，两者不混用。动态 Go 属性与内容仍用显式 Renderer，不提前计算隐藏页回调；Region 恢复与已有草稿契约相同。

`Selection.Type` 使用 `CheckboxSelection` 或 `RadioSelection`，默认 checkbox；`CheckStrictly` 默认 true，显式 false 使用原父子关联算法，禁用节点保留其边界。`Align` 声明选择列对齐。`GetCheckboxProps` 是同步表达式，输入 `{record}`，返回 disabled、indeterminate、name、title、aria 等原生标量属性（不接收 style 或事件函数）；checked/defaultChecked 仍由唯一选择状态管理，不能在属性表达式中声明。`TitleCheckboxProps` 为表头 checkbox 提供原生属性。`OnSelect` 返回完整 Record、SelectedRows、Selected 与真实 NativeEvent，随后才触发 OnChange；Record/SelectedRows 使用 `value.Value` 保留原元数据。

`Selections:true` 使用内置全部、反选和清空菜单；也可提供 `[]SelectionAction`，或 `[]SelectionItem[K]` 混合内置 Action 与业务项。业务项声明独立 Key、Text 和 `OnSelect`，回调接收 `ChangeableRowKeys`，需要改变选择时通过现有 Bind 模型或业务命令更新。内置项不能再覆盖 Key、Text 或回调。批量回调包括 OnSelectAll、OnSelectInvert、OnSelectNone 与 OnSelectMultiple，继续沿原选择状态工作，不另建菜单选择模型。

`Ref.ScrollTo(top)` 保留像素简写；`ScrollToRow(ScrollToOptions{Key: "a", Align: ScrollStart, Offset: option.Some(-12.0)})` 可按当前行键定位，或使用零起始 Index。Top 显式提供时优先；Align 支持 ScrollNearest/Start/Center/End，Offset 保留正负值与显式零。`OnScroll` 提供真实正文滚动事件。`NativeElementID()` 指向实际 Table 根；`GetNativeElement()` 返回 typed Query，通过 `table.Capture(query, state.Ref[table.NativeElementDescriptor])` 将 `{id,root,component}` 写入明确模型，DOM 对象仍留在浏览器。排序、Renderer 和 Region 继续恢复同一个 Table 的选择、滚动与 Go 内容模型；物理子节点身份仍沿已有内容边界。

固定列按表格容器的实际宽度调整。表格需要横向滚动，且两侧固定列之间的剩余空间放不下最窄的一列时，表头、表体和汇总行会暂时解除列固定，让所有列都能横向滚动查看。容器变宽后自动恢复原有固定设置。

`Virtual:true` 使用原 VirtualTable 的 BodyGrid/BodyLine/VirtualCell 和共享虚拟列表，正文为 div/flex 布局，表头与固定汇总仍使用原 Table。它不会生成全部 tbody 行再裁剪。推荐给 `Scroll.X` 和 `Scroll.Y` 提供数值尺寸；行高由实际 token、size、已挂载行与展开内容测量取得。静态 DataIndex 直接随窗口切换，选择、固定列和 Ref 定位仍属于同一个 Table 状态。

带 Go `OnCell`、`OnRow`、RowClassName 回调、Render 或展开内容的虚拟表格使用显式 `NewRenderer`，服务器按实际窗口及合并补行准备内容，不预先渲染所有记录的 Go 组件。RowSpan 跨窗口时由原 extraRender 扫描补出合并单元格；VirtualCell 沿原规则隐藏普通占位单元格，并按列宽与跨度设置 flex 布局。不要依赖虚拟正文中的 td/th 标签或用普通 tbody 选择器定位行。

虚拟非空数据使用原自定义 body 分支，非固定 Summary 不随正文输出；需要可见汇总时使用 `SummaryTop` 或 `SummaryBottom`。底部滚动使用 BodyGrid 的虚拟滚动条，避免另挂普通 StickyScrollBar。当前窗口内的 Go 草稿、焦点和 Region 恢复继续沿现有模型契约；窗口外内容会卸载，不将所有行的 Go 来源保留为隐藏缓存，物理子 Input 身份沿已有边界记录。

选择列需要记录类型的 Go 内容时，使用 `RowSelection[T,K]`，内嵌原 `Selection[K]`：`RenderCell(ctx, checked, record, index, origin)` 返回 `content.Node`，`OnCell(ctx, record, index)` 返回原 `CellProps`。RenderCell 的 index 沿原 renderIndex，树中可能是兄弟序号；OnCell 使用展开后的 flat-row 位置。自定义内容与属性要求显式 `NewRenderer`，选择键继续由原 SelectedRowKeys/Bind 管理。

RenderCell 的 Origin 是原 Checkbox/Radio 的单次 Go 来源，可用 `origin.Component()` 作为包装元素的真实子组件；只能采用一次，不能通过克隆增加第二个选择控件。返回内容可添加提示、已选文字和真实 Input；Input 的 ID/模型按 `ContentRole(ctx).PhysicalOwner` 派生，普通 selection 与 selection-extra 的物理所有者分别保持稳定。`OnCell` 继续支持真实单元格属性、样式、事件与跨度。普通零跨度格仍调用 RenderCell 工厂，但不渲染或挂载返回组件；虚拟隐藏格不调用工厂，只有实际合并补行准备内容。

`Selection.RenderColumnTitle(ctx, origin)` 与 ColumnTitle 互斥，使用同一显式 Renderer。Checkbox 的 header Origin 只包含原表头 Checkbox，不带选择菜单；即使 HideSelectAll 为 true，工厂也可明确采用该控件。Radio 的 header Origin 为未设置的 Node，业务标题可直接返回文字，不应补造 Checkbox。虚拟选择列同样只准备当前窗口及合并补行的 Go 来源，排序和选中状态变化会取得当前 Go HTML；Region、草稿与物理身份沿已有内容契约处理。

顶层列的 `Responsive` 使用共享 Grid 断点，声明后用 `NewRenderer` 渲染当前可见列。`MinWidth` 在 auto 表格布局中生效。`Ellipsis` 接受布尔值或 `EllipsisOptions{ShowTitle: option.Some(false)}`。

`Components` 接收原生表格、表头、正文、行和单元格的 Go 渲染器。普通正文使用 tbody、tr、td 或 th，虚拟正文对应 div；工厂保留传入属性并渲染子内容一次。`Components.ExpandIcon` 定制按钮内容，`Type` 为 `"row"` 时 `Record` 是当前行，为 `"all"` 时 `Record` 为 nil。未提供时可沿用 `Expandable.ExpandIcon` 定制行图标。`ExpandedRowClassName` 返回展开内容所属行的类。上述 Go 工厂用 `NewRenderer`。

`ShowSorterTooltip` 是布尔值或 `SorterTooltipOptions`，可设于表格或单列。目标可选 `full-header` 或 `sorter-icon`。`Locale` 覆盖当前表格的语言文本，`Filter.Label` 提供 Go 富内容，`Filter.Text` 参与搜索。`PopupContainer` 指向筛选、选择与排序提示的容器元素 ID。`RowHoverable` 控制行悬浮样式。
