package treeselectdemo

const TreeSelectExample = `selected := state.New("selected-project", (*string)(nil))
treeselect.New(treeselect.Props[*string]{
    ID: "project-tree-select", Bind: state.Bind(selected), AllowClear: true,
    TreeDefaultExpandedKeys: treeselect.Keys([]string{"project"}),
    TreeData: []treeselect.Node{{
        Value: "project", Title: content.Text("项目"),
        Children: []treeselect.Node{
            {Value: "docs", Title: content.Text("文档")},
            {Value: "source", Title: content.Text("源码")},
        },
    }},
})
// 多选使用 []string；展开 keys 通过独立 Keys / BindKeys 声明。
// TreeTitleRender / TagRender 使用 NewRenderer 和明确的 Version。`
