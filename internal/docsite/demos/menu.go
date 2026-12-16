package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/layout"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"

	"github.com/a-h/templ"
)

const MenuExample = `menu.New(menu.Props{
    Mode: menu.Inline,
    DefaultSelectedKeys: option.Some([]string{"overview"}),
    DefaultOpenKeys: option.Some([]string{"workspace"}),
    Items: []menu.Item{
        {Key: key.String("overview"), Label: content.Text("概览")},
        {Key: key.String("workspace"), Label: content.Text("工作空间"),
         Children: []menu.Item{
             {Key: key.String("projects"), Label: content.Text("项目")},
             {Key: key.String("members"), Label: content.Text("成员")},
         }},
    },
})`

func menuNormalItems() []menu.Item {
	return []menu.Item{
		{Key: key.String("overview"), Label: content.Text("概览")},
		{Key: key.String("workspace"), Label: content.Text("工作空间"), Children: []menu.Item{
			{Key: key.String("projects"), Label: content.Text("项目")},
			{Key: key.String("members"), Label: content.Text("成员")},
			{Key: key.String("archive"), Label: content.Text("已归档"), Disabled: true},
		}},
		{Type: menu.Divider, Key: key.String("divider")},
		{Key: key.String("settings"), Label: content.Text("设置")},
	}
}

func MenuScenarios() []Scenario {
	draft := content.View(templ.ComponentFunc(func(ctx context.Context, out io.Writer) error {
		role, ok := menu.ContentRole(ctx)
		if !ok {
			return fmt.Errorf("menu demo: missing content role")
		}
		return input.New(input.Props{ID: "menu-normal-draft-" + role.Part, DefaultValue: option.Some("可以编辑的备注"), Style: semantic.Style{"width": "140px"}}).Render(ctx, out)
	}))
	inlineItems := append(menuNormalItems(), menu.Item{Key: key.String("draft"), Label: draft})
	horizontalItems := []menu.Item{}
	for _, entry := range []struct{ key, label string }{{"home", "首页"}, {"products", "产品"}, {"solutions", "解决方案"}, {"resources", "资源中心"}, {"community", "开发者社区"}, {"support", "支持与服务"}} {
		horizontalItems = append(horizontalItems, menu.Item{Key: key.String(entry.key), Label: content.Text(entry.label)})
	}
	collapsed := state.New("menu-normal-collapsed", false)
	sider := layout.New(layout.Props{ID: "menu-normal-layout", Style: semantic.Style{"width": "100%", "min-height": "280px"}},
		layout.Sider(layout.SiderProps{ID: "menu-normal-sider", Collapsible: true, Bind: state.Bind(collapsed), Width: 200, CollapsedWidth: 80},
			menu.New(menu.Props{ID: "menu-normal-sider-nav", Mode: menu.Inline, Theme: menu.Dark, DefaultSelectedKeys: option.Some([]string{"overview"}), Items: menuNormalItems()})),
		layout.Content(layout.PartProps{Style: semantic.Style{"padding": "20px", "background": "var(--ant-color-bg-container)"}}, antgo.Text("点击侧栏底部箭头折叠；折叠后悬停菜单项可查看完整标题。")))
	return []Scenario{
		{ID: "menu-inline", Title: "内嵌菜单", Description: "展开子菜单并选择条目，真实 Go 内容保持可编辑。", Content: menu.New(menu.Props{ID: "menu-normal-inline", Mode: menu.Inline, DefaultSelectedKeys: option.Some([]string{"overview"}), DefaultOpenKeys: option.Some([]string{"workspace"}), Items: inlineItems, Style: semantic.Style{"width": "240px", "max-width": "100%"}})},
		{ID: "menu-horizontal", Title: "水平导航", Description: "空间不足时自动收纳到更多菜单。", Wide: true, Content: menu.New(menu.Props{ID: "menu-normal-horizontal", Mode: menu.Horizontal, DefaultSelectedKeys: option.Some([]string{"home"}), Items: horizontalItems, Style: semantic.Style{"width": "100%"}})},
		{ID: "menu-popup", Title: "深色弹出菜单", Description: "悬停工作空间查看子菜单，也可使用方向键和 Enter。", Content: menu.New(menu.Props{ID: "menu-normal-popup", Mode: menu.Vertical, Theme: menu.Dark, DefaultSelectedKeys: option.Some([]string{"projects"}), Items: menuNormalItems(), Style: semantic.Style{"width": "240px", "max-width": "100%"}})},
		{ID: "menu-sider", Title: "折叠侧栏", Description: "Menu 随 Sider 的同一份折叠模型更新布局与标题提示。", Wide: true, Content: layoutSurface(sider)},
	}
}
