package tabledemo

const TableExample = `type Row struct {
    Key string ` + "`json:\"key\"`" + `
    Name string ` + "`json:\"name\"`" + `
    Age int ` + "`json:\"age\"`" + `
}
table.New(table.Props[Row]{
    Ref: table.NewRef("members"), RowKey: "key", DataSource: rows,
    Columns: []table.Column[Row]{
        {Key: "name", DataIndex: "name", Title: content.Text("姓名")},
        {Key: "age", DataIndex: "age", Title: content.Text("年龄")},
    },
    Pagination: table.PaginationConfig{DefaultPageSize: option.Some(5.0)},
})
// 动态分页/筛选中的 Go Render、Title、Footer 使用显式 NewRenderer。
// Table.OnChange 的 Pagination、Sorter 及 Filters 值保留原生动态形状。
// event.Extra.Rows() 将完整当前数据（含树形 children）解码回 []Row。`

const TableSummaryExample = `renderer, err := table.NewRenderer("/queries/reports/render", table.Props[Report]{
    ID: "reports", RowKey: "key", DataSource: reports, Columns: columns,
    Pagination: table.PaginationConfig{DefaultPageSize: option.Some(2.0)},
    Summary: func(ctx context.Context, pageRows []Report) (table.Summary, error) {
        income, expense := 0, 0
        for _, row := range pageRows { income += row.Income; expense += row.Expense }
        return table.Summary{Rows: []table.SummaryRow{{Key: key.String("totals"), Cells: []table.SummaryCell{
            {Index: 0, ColSpan: option.Some(2), Content: content.Text("本页合计")},
            {Index: 2, Align: "right", Content: content.Text(fmt.Sprint(income))},
            {Index: 3, Align: "right", Content: content.Text(fmt.Sprint(expense))},
            {Index: 4, Align: "right", Content: content.Text(fmt.Sprint(income-expense))},
        }}}}, nil
    },
}, table.RendererConfig[Report]{Version: "reports-v1"})
if err != nil { return err }
mux.Handle(renderer.Path(), app.EventHandler(renderer))
renderer.Table()
// Summary 读取排序、筛选和分页后的本页记录；固定位置用 SummaryTop / SummaryBottom。
// Cell.Index 对应最终 leaf 列索引，合并、固定列及滚动条补列由原 SummaryCell 处理。`

const TableStickyExample = `table.New(table.Props[Report]{
    ID: "sticky-reports", RowKey: "key", DataSource: reports, Columns: columns,
    Pagination: false,
    Scroll: &table.ScrollConfig{X: 1200},
    Sticky: table.StickyConfig{
        OffsetHeader: option.Some(72.0),
        OffsetSummary: option.Some(16.0),
        OffsetScroll: option.Some(0.0),
        Container: container.Window(),
    },
    Summary: func(ctx context.Context, pageRows []Report) (table.Summary, error) {
        return table.Summary{Fixed: table.SummaryBottom, Rows: summaryRows(pageRows)}, nil
    },
})
// 局部滚动容器使用 container.Element("report-scroll")，并在容器设置 overflow:auto。
// Sticky 不要求 Scroll.Y；Header/Summary 跟随最近滚动祖先，Container 决定底部滚动条的视口。
// Go 内容随分页重算时使用 table.NewRenderer，稳定的汇总行 Key/PhysicalOwner 用于恢复模型草稿。`

const TableCellExample = `table.New(table.Props[Report]{
    ID: "reports", RowKey: "key", DataSource: reports, Pagination: false,
    Columns: []table.Column[Report]{
        {Key: "department", DataIndex: "department", Title: content.Text("部门"), RowScope: "rowgroup",
            OnCell: func(ctx context.Context, row Report, index int) (table.CellProps, error) {
                span := 1
                if index == 0 { span = 2 }
                if index == 1 { span = 0 }
                return table.CellProps{RowSpan: option.Some(span)}, nil
            },
        },
        {Key: "name", DataIndex: "name", Title: content.Text("项目"), RowScope: "row"},
        {Key: "internal", DataIndex: "internal", Hidden: true},
    },
    OnRow: func(ctx context.Context, row Report, index int) (table.RowProps, error) {
        return table.RowProps{Attrs: templ.Attributes{"aria-label": row.Name}}, nil
    },
})
// Column.ColSpan/RowSpan 声明表头跨度；正文合并由 OnCell 返回的跨度决定。
// 0 span 的单元格与 Hidden 列不渲染 Go 内容。动态 Go 属性/内容使用显式 NewRenderer。`

const TableVirtualExample = `ref := table.NewRef("virtual-reports")
table.New(table.Props[Report]{
    Ref: ref, RowKey: "key", DataSource: reports, Columns: columns,
    Virtual: true, Pagination: false,
    Scroll: &table.ScrollConfig{X: 1040, Y: 320},
})
ref.ScrollToRow(table.ScrollToOptions{Key: "report-2501", Align: table.ScrollStart})
// Virtual 使用原 VirtualTable 的 div/flex BodyGrid 与虚拟滚动条，不裁剪 tbody 行。
// 静态 DataIndex 直接在浏览器切换窗口；含 Go OnCell/Render 的窗口使用显式 NewRenderer。
// Scroll.X/Y 提供数值尺寸，行高从实际 token、size 和已挂载行测量取得。`

const TableSelectionContentExample = `selection := table.RowSelection[Member, string]{
    Selection: table.Selection[string]{Bind: state.Bind(selected)},
    RenderCell: func(ctx context.Context, checked bool, member Member, index int, origin content.Node) (content.Node, error) {
        label := "未选"
        if checked { label = "已选" }
        return content.View(element.New("span", element.Props{},
            origin.Component(), antgo.Text(label))), nil
    },
    OnCell: func(ctx context.Context, member Member, index int) (table.CellProps, error) {
        return table.CellProps{Attrs: templ.Attributes{"title": member.Name}}, nil
    },
}
renderer, err := table.NewRenderer("/queries/members/render", table.Props[Member]{
    ID: "members", RowKey: "key", DataSource: members, Columns: columns,
    RowSelection: selection,
}, table.RendererConfig[Member]{Version: "members-selection-v1"})
if err != nil { return err }
mux.Handle(renderer.Path(), app.EventHandler(renderer))
renderer.Table()
// Origin 是真实 Checkbox/Radio，仅采用一次。RenderColumnTitle 的 radio Origin 未设置。
// checked 与原选择状态同步；记录属性和 Go 内容更新继续通过显式 Renderer。`

const TableFiltersExample = `columns := []table.Column[Member]{
    {Key: "team", DataIndex: "team", Title: content.Text("团队"),
     Filters: []table.Filter{{Text: "Platform", Value: "platform"}, {Text: "Product", Value: "product"}},
     FilterMode: table.FilterTree, FilterSearch: true,
     OnFilter: expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("team")), expr.Get(expr.Value(), expr.Literal("value"))),
    },
}
// FilterMenu 支持真实子菜单；FilterMultiple=false 使用 Radio。
// FilterOnClose=false 时先改草稿，再显式确认。
// 自定义 Go 面板通过 RenderFilterDropdown 获得当前 SelectedKeys、Visible 与 FilterRef，使用 NewRenderer。
// info.Ref.SetSelectedKeys([]string{"platform"})、Confirm()、ClearFilters()、Close() 都是同一筛选状态上的动作。`

const TableSelectionExample = `selected := state.New("member-selection", []string{})
table.New(table.Props[Member]{
    ID: "members", RowKey: "key", DataSource: members, Columns: columns,
    RowSelection: table.Selection[string]{
        Type: table.RadioSelection,
        Bind: state.Bind(selected),
        GetCheckboxProps: expr.Object(map[string]expr.Expression{
            "disabled": expr.Call("not", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("active"))),
        }),
        OnSelect: selectedEndpoint.Binding(),
        OnChange: changedEndpoint.Binding(),
    },
})
// CheckboxSelection 可配 CheckStrictly:false 关联父子，以及 Selections 内置/业务菜单。
ref := table.NewRef("scrollable-members")
ref.ScrollToRow(table.ScrollToOptions{Key: "member-8", Align: table.ScrollStart, Offset: option.Some(-12.0)})
native := state.New("members-native", table.NativeElementDescriptor{})
table.Capture(ref.GetNativeElement(), native) // 将实际根描述写入明确模型；不传递 DOM 对象。`
