package paginationdemo

const PaginationExample = `current := state.New("current-page", 1.0)
pageSize := state.New("page-size", 10.0)
pagination.New(pagination.Props{
    Total: 240,
    Bind: state.Bind(current),
    PageSizeBind: state.Bind(pageSize),
    ShowSizeChanger: true,
    ShowQuickJumper: true,
})`

const PaginationRendererExample = `renderer, err := pagination.NewRenderer("/queries/orders/pages",
    pagination.Props{Ref: pagination.NewRef("orders-pages"), Total: 240},
    pagination.RendererConfig{
        Version: "orders-v1",
        ShowTotal: func(ctx context.Context, info pagination.TotalInfo) (content.Node, error) {
            return content.Text(fmt.Sprintf("共 %g 条", info.Total)), nil
        },
    })
// 检查 err 后注册查询并渲染组件。
mux.Handle(renderer.Path(), app.EventHandler(renderer))
renderer.Pagination()`
