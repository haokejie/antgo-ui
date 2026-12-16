package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/list"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"

	"github.com/a-h/templ"
)

const ListExample = `list.New(list.Props[string]{
    DataSource: []string{"使用指南", "组件 API", "主题配置"},
    Bordered: true,
    RenderItem: func(title string, index int) templ.Component {
        return list.Item(list.ItemProps{},
            list.Meta(list.MetaProps{
                Title: content.Text(title),
                Description: content.Text("使用普通 Go / templ 内容"),
            }),
        )
    },
})`

func ListScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	data := []string{"使用指南", "组件 API", "主题配置", "状态与事件", "Go 内容", "应用接入", "文档演示", "资源分发"}
	item := func(title string, index int) templ.Component {
		return list.Item(list.ItemProps{}, list.Meta(list.MetaProps{Title: content.Text(title), Description: content.Text(fmt.Sprintf("本页第 %d 项", index+1))}))
	}
	renderer, err := list.NewRenderer("/actions/list-normal-render", list.Props[string]{
		Ref: list.NewRef("list-normal-pagination"), DataSource: data, Bordered: true,
		Header:     content.Text("文档目录"),
		Pagination: &list.PaginationConfig{Position: list.Both, Props: pagination.Props{DefaultPageSize: option.Some(3.0), ShowSizeChanger: false}},
	}, list.RendererConfig[string]{Version: "docs-v1", RenderItem: func(_ context.Context, title string, index int) (templ.Component, error) {
		return item(title, index), nil
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	wrap := func(children ...templ.Component) templ.Component {
		return element.New("div", element.Props{Style: semantic.Style{"width": "100%", "min-width": "0"}}, children...)
	}
	action := func(label string) content.Node {
		return content.View(element.HTML("a")(templ.Attributes{"href": "#list-basic"}, antgo.Text(label)))
	}
	return []Scenario{
		{ID: "list-basic", Title: "基本列表", Description: "标题、说明、头部和尾部使用 Go 内容，边框与尺寸由 List 控制。", Content: wrap(list.New(list.Props[string]{ID: "list-normal-basic", DataSource: data[:3], Bordered: true, Header: content.Text("文档"), Footer: content.Text("共 3 项"), RenderItem: item}))},
		{ID: "list-actions", Title: "操作与附加内容", Description: "横向列表通过 Item.Actions 和 Extra 展示操作；Meta 保留标题与说明的结构。", Content: wrap(list.New(list.Props[string]{ID: "list-normal-actions", DataSource: data[:2], RenderItem: func(title string, index int) templ.Component {
			return list.Item(list.ItemProps{Actions: []content.Node{action("查看"), action("收藏")}, Extra: content.Text("已更新")}, list.Meta(list.MetaProps{Title: content.Text(title), Description: content.Text("继续了解组件的用法与参数")}))
		}}))},
		{ID: "list-vertical", Title: "竖向布局", Description: "竖向布局把操作放在内容下方，附加信息保留独立区域。", Content: wrap(list.New(list.Props[string]{ID: "list-normal-vertical", ItemLayout: list.Vertical, DataSource: data[:2], RenderItem: func(title string, index int) templ.Component {
			return list.Item(list.ItemProps{Actions: []content.Node{action("查看详情")}, Extra: content.Text("AntGo UI")}, list.Meta(list.MetaProps{Title: content.Text(title), Description: content.Text("Go / templ 组件")}), list.Value(content.Text("组件支持普通内容、模型与显式事件端点。")))
		}}))},
		{ID: "list-grid", Title: "响应式网格", Description: "使用 Grid 的断点和间距；宽屏多列，窄屏单列。", Content: wrap(list.New(list.Props[string]{ID: "list-normal-grid", DataSource: data[:4], Grid: &list.GridConfig{Column: 3, XS: option.Some(1.0), SM: option.Some(2.0), LG: option.Some(4.0), Gutter: 16}, RenderItem: func(title string, _ int) templ.Component {
			return list.Item(list.ItemProps{Style: semantic.Style{"border": "1px solid #d9d9d9", "padding": "16px"}}, list.Meta(list.MetaProps{Title: content.Text(title), Description: content.Text("响应式内容卡片")}))
		}}))},
		{ID: "list-pagination", Title: "分页与 Go 渲染", Description: "上下两个分页器共享页码，切页通过显式 HTTP Renderer 重新执行当前页的 Go 内容；index 从当前页的 0 开始。", Content: wrap(renderer.List())},
		{ID: "list-content", Title: "Go 输入与 RTL", Description: "头部嵌入真实 Go 输入框，方向从 Provider 继承。", Content: wrap(config.Provider(config.Props{Direction: config.RTL}, list.New(list.Props[string]{ID: "list-normal-content", DataSource: data[:2], Bordered: true, Header: content.View(input.New(input.Props{ID: "list-normal-note", Key: key.String("list-note"), DefaultValue: option.Some("文档备注"), Attrs: templ.Attributes{"aria-label": "列表备注"}})), RenderItem: item})))},
		{ID: "list-empty", Title: "空状态与加载", Description: "空数据使用内置 Empty 或 Locale.EmptyText；Loading 复用 Spin。", Content: wrap(list.New(list.Props[string]{ID: "list-normal-empty", Bordered: true}), list.New(list.Props[string]{ID: "list-normal-loading", Loading: true}))},
	}, nil
}
