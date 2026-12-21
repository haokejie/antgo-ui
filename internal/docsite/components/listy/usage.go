package listydemo

const ListyExample = `type Row struct { Key string ` + "`json:\"key\"`" + `; Label string ` + "`json:\"label\"`" + ` }
listy.New(listy.Props[Row]{
    Ref: listy.NewRef("contacts"), Items: rows, RowKey: "key",
    Height: option.Some(240.0), Virtual: option.Some(true),
    ItemRender: func(ctx context.Context, row Row, index int) (content.Node,error) {
        return content.Text(row.Label), nil
    },
})
// 默认非虚拟；需要长列表时显式开启 Virtual。
// 使用 role, ok := listy.ContentRole(ctx) 并确认 ok 后，以 role.PhysicalOwner 派生 Go Input 的实际 ID。
// 组标题和固定标题各有独立物理身份。`
