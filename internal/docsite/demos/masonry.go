package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/masonry"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"

	"github.com/a-h/templ"
)

const MasonryExample = `masonry.New(masonry.Props[string]{
    Columns: 3, Gutter: 16, Fresh: true,
    Items: []masonry.Item[string]{
        {Key: key.String("guide"), Data: "使用指南",
            Children: content.Text("Go 内容")},
        {Key: key.String("api"), Data: "组件 API",
            Children: content.Text("另一项内容")},
    },
})`

func masonryNormalTile(label string, height int, children ...templ.Component) content.Node {
	return content.View(element.New("div", element.Props{Style: semantic.Style{
		"height": fmt.Sprintf("%dpx", height), "box-sizing": "border-box", "padding": "12px",
		"border": "1px solid var(--ant-color-border-secondary)", "border-radius": "6px",
		"background": "var(--ant-color-fill-alter)",
	}}, append([]templ.Component{element.New("strong", element.Props{}, antgo.Text(label))}, children...)...))
}

func masonryNormalItems() []masonry.Item[string] {
	labels := []string{"使用指南", "组件 API", "主题配置", "状态与事件", "Go 内容", "资源分发"}
	heights := []int{88, 120, 72, 136, 96, 104}
	items := make([]masonry.Item[string], len(labels))
	for i, label := range labels {
		items[i] = masonry.Item[string]{Key: key.String(fmt.Sprintf("tile-%d", i)), Data: label, Children: masonryNormalTile(label, heights[i])}
	}
	return items
}

func MasonryScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	pinned := masonryNormalItems()
	pinned[1].Column = option.Some(2.0)
	fresh := make([]masonry.Item[string], 3)
	for i := range fresh {
		label := fmt.Sprintf("说明 %d", i+1)
		fresh[i] = masonry.Item[string]{Key: key.String(fmt.Sprintf("details-%d", i)), Data: label, Children: content.View(element.New("details", element.Props{Style: semantic.Style{"padding": "12px", "border": "1px solid var(--ant-color-border-secondary)", "border-radius": "6px"}},
			element.New("summary", element.Props{}, antgo.Text(label+"：展开内容")),
			element.New("p", element.Props{}, antgo.Text("展开后改变同一份内容的实际高度。")),
			element.New("p", element.Props{}, antgo.Text("Fresh 会观察条目尺寸，并重新排列后续内容。")),
		))}
	}
	renderItems := masonryNormalItems()
	for i := range renderItems {
		renderItems[i].Children = content.Node{}
	}
	renderer, err := masonry.NewRenderer("/queries/masonry-normal", masonry.Props[string]{
		Ref: masonry.NewRef("masonry-normal-renderer"), Items: renderItems, Fresh: true,
		Columns: map[string]float64{"xs": 1, "md": 2, "xl": 3}, Gutter: [2]any{16, 20},
	}, masonry.RendererConfig[string]{Version: "docs-v1", ItemRender: func(_ context.Context, info masonry.ItemInfo[string]) (content.Node, error) {
		children := []templ.Component{element.New("p", element.Props{}, antgo.Text(fmt.Sprintf("index %d · 第 %.0f 列", info.Index, info.Column+1)))}
		if info.Index == 1 {
			children = append(children, input.New(input.Props{ID: "masonry-normal-draft", Key: key.String("masonry-draft"), DefaultValue: option.Some("继续编辑"), Attrs: templ.Attributes{"aria-label": "瀑布流备注"}, Style: semantic.Style{"width": "100%"}}))
		}
		return masonryNormalTile(info.Data, []int{112, 156, 96, 136, 120, 104}[info.Index], children...), nil
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	wrap := func(child templ.Component) templ.Component {
		return element.New("div", element.Props{Style: semantic.Style{"width": "100%", "min-width": "0"}}, child)
	}
	return []Scenario{
		{ID: "masonry-basic", Title: "基本瀑布流", Description: "根据内容的实际高度选择当前较短的列，稳定保留数据顺序。", Content: wrap(masonry.New(masonry.Props[string]{ID: "masonry-normal-basic", Columns: 3, Gutter: 16, Items: masonryNormalItems()}))},
		{ID: "masonry-pinned", Title: "间距与指定列", Description: "横向和纵向间距可分别声明；条目 Column 从 0 开始，指定项优先进入目标列。", Content: wrap(masonry.New(masonry.Props[string]{ID: "masonry-normal-pinned", Columns: 3, Gutter: [2]any{12, 20}, Items: pinned}))},
		{ID: "masonry-responsive", Title: "响应式列数", Description: "随视口断点改变列数，窄屏单列展示；间距也可按断点声明。", Content: wrap(masonry.New(masonry.Props[string]{ID: "masonry-normal-responsive", Columns: map[string]float64{"xs": 1, "sm": 2, "lg": 3, "xl": 4}, Gutter: map[string]float64{"xs": 8, "md": 16}, Items: masonryNormalItems()}))},
		{ID: "masonry-fresh", Title: "内容高度变化", Description: "展开任意说明，观察真实内容尺寸变化后重新排布。Fresh 观察条目本身的尺寸。", Content: wrap(masonry.New(masonry.Props[string]{ID: "masonry-normal-fresh", Columns: 2, Gutter: 16, Fresh: true, Items: fresh}))},
		{ID: "masonry-rtl", Title: "RTL 方向", Description: "从 Provider 继承方向，使用逻辑方向定位条目。", Content: wrap(config.Provider(config.Props{Direction: config.RTL}, masonry.New(masonry.Props[string]{ID: "masonry-normal-rtl", Columns: 3, Gutter: 16, Items: masonryNormalItems()})))},
		{ID: "masonry-renderer", Title: "Go 渲染与实际列", Description: "ItemRender 接收实际列号与 index；显式 Renderer 通过 HTTP 更新内容，输入草稿沿逻辑身份恢复。改变窗口宽度可观察重新分列。", Content: wrap(renderer.Masonry())},
	}, nil
}
