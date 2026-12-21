package transferdemo

const TransferExample = `target := state.New("enabled-features", []string{"theme"})
transfer.New(transfer.Props[string]{
    Ref: transfer.NewRef("feature-transfer"),
    DataSource: []transfer.Item{
        {Key: "guide", Title: "使用指南"},
        {Key: "theme", Title: "主题配置"},
        {Key: "runtime", Title: "状态与事件"},
    },
    BindTargetKeys: state.Bind(target),
    Render: func(item transfer.Item) transfer.RenderResult {
        return transfer.RenderResult{Label: content.Text(item.Title)}
    },
})`
