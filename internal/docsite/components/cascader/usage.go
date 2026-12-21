package cascaderdemo

const CascaderExample = `path := state.New("project-path", []string{"project", "docs"})
cascader.New[string](cascader.Props[string]{
    ID: "project-picker", Bind: state.Bind(path),
    Options: []cascader.Option{{
        Value: "project", Label: content.Text("项目"),
        Children: []cascader.Option{
            {Value: "docs", Label: content.Text("文档")},
            {Value: "source", Label: content.Text("源码")},
        },
    }},
})
// Multiple 的 Bind 使用 [][]string；Panel 不创建输入框或 Ref。`
