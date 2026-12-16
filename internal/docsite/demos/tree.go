package demos

import (
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tree"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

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

func treeNormalNodes() []tree.Node {
	return []tree.Node{{Key: "project", Title: content.Text("AntGo UI"), Children: []tree.Node{
		{Key: "docs", Title: content.Text("文档"), Children: []tree.Node{
			{Key: "guide", Title: content.Text("使用指南")},
			{Key: "api", Title: content.Text("组件 API")},
		}},
		{Key: "source", Title: content.Text("源码")},
		{Key: "archive", Title: content.Text("归档（禁用）"), Disabled: true},
	}}}
}

func TreeScenarios() []Scenario {
	selected := state.New("tree-normal-selected", []string{})
	checked := state.New("tree-normal-checked", []string{"source"})
	strict := state.New("tree-normal-strict", tree.CheckedKeys[string]{Checked: []string{"source"}, HalfChecked: []string{"project"}})
	ref := tree.NewRef("tree-normal-virtual")
	rows := make([]tree.Node, 100)
	for i := range rows {
		rows[i] = tree.Node{Key: fmt.Sprintf("row-%d", i), Title: content.Text(fmt.Sprintf("资源 %03d", i+1))}
	}
	wrap := func(children ...templ.Component) templ.Component {
		return element.New("div", element.Props{Style: semantic.Style{"width": "100%"}}, children...)
	}
	return []Scenario{
		{ID: "tree-directory", Title: "目录树", Description: "目录树默认显示文件图标并使用整行选择；点击目录展开，文件保留独立身份。", Content: wrap(tree.NewDirectory(tree.Props[string]{ID: "tree-normal-directory", DefaultExpandAll: true, TreeData: []tree.Node{{Key: "folder", Title: content.Text("项目文件"), Children: []tree.Node{
			{Key: "readme", Title: content.Text("README.md"), IsLeaf: option.Some(true)},
			{Key: "guide-file", Title: content.Text("使用指南.md"), IsLeaf: option.Some(true)},
		}}}}))},
		{ID: "tree-basic", Title: "展开与选择", Description: "展开项目层级，点击节点或使用方向键选择；禁用节点保留展示。", Content: wrap(tree.New(tree.Props[string]{ID: "tree-normal-basic", TreeData: treeNormalNodes(), DefaultExpandedKeys: option.Some([]string{"project"}), BindSelected: state.Bind(selected)}))},
		{ID: "tree-check", Title: "级联勾选", Description: "父子节点联动，部分选中时显示半选状态；模型保存已勾选的节点。", Content: wrap(tree.New(tree.Props[string]{ID: "tree-normal-check", TreeData: treeNormalNodes(), DefaultExpandAll: true, Checkable: true, BindChecked: state.Bind(checked)}))},
		{ID: "tree-strict", Title: "独立勾选与连接线", Description: "checkStrictly 让父子节点独立勾选，checked 与 halfChecked 分别保存；连接线展示层级。", Content: wrap(tree.New(tree.Props[string]{ID: "tree-normal-strict", TreeData: treeNormalNodes(), DefaultExpandAll: true, Checkable: true, CheckStrictly: true, BindChecked: state.Bind(strict), ShowLine: true}))},
		{ID: "tree-virtual", Title: "虚拟列表与 Ref", Description: "固定高度展示一百个节点，滚动按需呈现；Ref 可聚焦树或定位指定节点。", Content: wrap(
			tree.New(tree.Props[string]{Ref: ref, TreeData: rows, Height: option.Some(168.0), ItemHeight: option.Some(24.0)}),
			button.New(button.Props{ID: "tree-normal-focus", OnClick: event.Do[button.Click](ref.Focus())}, antgo.Text("聚焦树")),
			button.New(button.Props{ID: "tree-normal-scroll", OnClick: event.Do[button.Click](ref.ScrollTo(tree.ScrollOptions{Key: "row-79", Align: "top"}))}, antgo.Text("定位资源 080")),
		)},
		{ID: "tree-content", Title: "Go 内容与 RTL", Description: "节点标题嵌入真实 Go 输入框；勾选时保留草稿，折叠卸载后恢复初值。方向从 Provider 继承。", Content: wrap(config.Provider(config.Props{Direction: config.RTL},
			tree.New(tree.Props[string]{ID: "tree-normal-content", DefaultExpandAll: true, Checkable: true, TreeData: []tree.Node{
				{Key: "settings", Title: content.Text("项目设置"), Children: []tree.Node{
					{Key: "note", Title: content.View(input.New(input.Props{ID: "tree-normal-note", DefaultValue: option.Some("项目备注"), Attrs: templ.Attributes{"aria-label": "项目备注"}, Style: semantic.Style{"width": "140px"}}))},
					{Key: "notify", Title: content.Text("接收通知")},
				}},
			}}),
		))},
	}
}
