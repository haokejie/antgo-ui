package masonrydemo

const MasonryExample = `masonry.New(masonry.Props[string]{
    Columns: 3, Gutter: 16, Fresh: true,
    Items: []masonry.Item[string]{
        {Key: key.String("guide"), Data: "使用指南",
            Children: content.Text("Go 内容")},
        {Key: key.String("api"), Data: "组件 API",
            Children: content.Text("另一项内容")},
    },
})`
