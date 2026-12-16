package demos

import (
	"github.com/haokejie/antgo-ui/components/breadcrumb"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

const BreadcrumbExample = `breadcrumb.New(breadcrumb.Props{
    Items: []breadcrumb.ItemType{
        {Title: "首页", Href: option.Some("#home")},
        {Title: "项目", Href: option.Some("#projects")},
        {Title: "当前页面"},
    },
})`

func BreadcrumbScenarios() []Scenario {
	items := func() []breadcrumb.ItemType {
		return []breadcrumb.ItemType{{Title: "首页", Href: option.Some("#home")}, {Title: "项目", Href: option.Some("#projects")}, {Title: "当前页面"}}
	}
	return []Scenario{
		{ID: "breadcrumb-basic", Title: "基本用法", Description: "通过可访问的路径链接展示当前位置。", Content: breadcrumb.New(breadcrumb.Props{ID: "breadcrumb-normal-basic", Items: items()})},
		{ID: "breadcrumb-separator", Title: "自定义分隔符", Description: "使用 Separator 设置路径之间的分隔内容。", Content: breadcrumb.New(breadcrumb.Props{ID: "breadcrumb-normal-separator", Items: items(), Separator: content.Text(">")})},
		{ID: "breadcrumb-params", Title: "路由参数", Description: "Path 按路径逐级累积，Params 替换路由参数。", Content: breadcrumb.New(breadcrumb.Props{ID: "breadcrumb-normal-params", Params: map[string]any{"project": "antgo"}, Items: []breadcrumb.ItemType{{Title: "工作区", Path: option.Some("workspace")}, {Title: "AntGo UI", Path: option.Some(":project")}, {Title: "组件", Path: option.Some("components")}}})},
		{ID: "breadcrumb-menu", Title: "带下拉菜单", Description: "点击当前层级展开同级入口，菜单复用 Dropdown。", Content: breadcrumb.New(breadcrumb.Props{ID: "breadcrumb-normal-menu", Items: []breadcrumb.ItemType{{Title: "首页", Href: option.Some("#home")}, {Title: "组件", Href: option.Some("#components"), Menu: &breadcrumb.Menu{Items: []breadcrumb.MenuItem{{Item: menu.Item{Key: key.String("button"), Label: content.Text("Button 按钮")}, Path: "/button"}, {Item: menu.Item{Key: key.String("dropdown"), Label: content.Text("Dropdown 下拉菜单")}, Path: "/dropdown"}}}, DropdownProps: &dropdown.Props{Trigger: []dropdown.Trigger{dropdown.Click}}}, {Title: "当前页面"}}})},
		{ID: "breadcrumb-go", Title: "真实 Go 内容", Description: "路径内容可以组合 Go 控件，保持单一输入框身份。", Content: breadcrumb.New(breadcrumb.Props{ID: "breadcrumb-normal-go", Items: []breadcrumb.ItemType{{Title: "工作区"}, {Title: content.View(input.New(input.Props{ID: "breadcrumb-normal-input", DefaultValue: option.Some("编辑页面名称"), Style: semantic.Style{"width": "150px"}}))}}})},
	}
}
