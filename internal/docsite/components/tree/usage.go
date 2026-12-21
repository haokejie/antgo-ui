package treedemo

const TreeExample = `selected := state.New("selected", []string{})
tree.New(tree.Props[string]{
    ID: "project-tree", BindSelected: state.Bind(selected),
    DefaultExpandedKeys: option.Some([]string{"project"}),
    TreeData: []tree.Node{{
        Key: "project", Title: content.Text("项目"),
        Children: []tree.Node{
            {Key: "docs", Title: content.Text("文档")},
            {Key: "src", Title: content.Text("源码")},
        },
    }},
})`
