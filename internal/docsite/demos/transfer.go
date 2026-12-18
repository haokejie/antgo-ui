package demos

import (
	"fmt"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/transfer"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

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

func transferViewport(id string, child templ.Component) templ.Component {
	return element.New("div", element.Props{ID: id + "-viewport", Style: semantic.Style{"width": "100%", "max-width": "100%", "overflow-x": "auto", "padding-block-end": "4px"}, Attrs: templ.Attributes{"role": "region", "aria-label": "穿梭框双栏区域，窄屏可横向滚动", "tabindex": 0}},
		element.New("div", element.Props{Style: semantic.Style{"width": "max-content"}}, child),
	)
}

func TransferScenarios(_ *http.ServeMux, _ *antgo.App) ([]Scenario, error) {
	items := []transfer.Item{
		{Key: "guide", Title: "使用指南"}, {Key: "api", Title: "组件 API"},
		{Key: "theme", Title: "主题配置"}, {Key: "runtime", Title: "状态与事件"},
		{Key: "form", Title: "表单校验"}, {Key: "assets", Title: "资源分发"},
	}
	renderTitle := func(item transfer.Item) transfer.RenderResult {
		return transfer.RenderResult{Label: content.Text(item.Title)}
	}
	makeProps := func(name string, data []transfer.Item, initial []string) (transfer.Props[string], state.Ref[[]string]) {
		id := "transfer-normal-" + name
		target := state.New(id+"-target", initial)
		return transfer.Props[string]{Ref: transfer.NewRef(id), DataSource: data, BindTargetKeys: state.Bind(target), Titles: []content.Node{content.Text("待选项目"), content.Text("已选项目")}, Render: renderTitle}, target
	}
	column := func(children ...templ.Component) templ.Component {
		return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
	}

	basic, basicTarget := makeProps("basic", items, []string{"theme", "runtime"})
	basicSelected := state.New("transfer-normal-basic-selected", []string{})
	basic.BindSelectedKeys = state.Bind(basicSelected)
	basicContent := column(
		transferViewport(basic.Ref.ID(), transfer.New(basic)),
		button.New(button.Props{ID: "transfer-normal-basic-reset", OnClick: event.Do[button.Click](state.Set(basicTarget, []string{"theme", "runtime"}), state.Set(basicSelected, []string{}))}, antgo.Text("恢复初始选择")),
	)

	searchItems := append([]transfer.Item(nil), items...)
	searchItems[1].Disabled, searchItems[2].Disabled = true, true
	search, _ := makeProps("search", searchItems, []string{"theme", "assets"})
	search.ShowSearch = transfer.SearchConfig{Placeholder: "搜索项目"}

	pageItems := make([]transfer.Item, 16)
	pageTargets := make([]string, 0, 8)
	for i := range pageItems {
		id := fmt.Sprintf("page-%02d", i+1)
		pageItems[i] = transfer.Item{Key: id, Title: fmt.Sprintf("项目 %02d", i+1)}
		if i >= 8 {
			pageTargets = append(pageTargets, id)
		}
	}
	paged, _ := makeProps("pagination", pageItems, pageTargets)
	paged.Pagination = transfer.PaginationConfig{PageSize: option.Some(4.0)}
	paged.ShowSearch = true

	oneWay, _ := makeProps("one-way", items, []string{"api", "theme"})
	oneWay.OneWay = true

	goLabel, _ := makeProps("content", []transfer.Item{{Key: "note", Title: "项目备注"}, {Key: "guide", Title: "使用指南"}, {Key: "api", Title: "组件 API"}}, []string{"api"})
	note := state.New("transfer-normal-content-note", "本次更新")
	actionResult := state.New("transfer-normal-content-action", "尚未点击移动按钮")
	goLabel.ShowSearch = transfer.SearchConfig{Placeholder: "搜索 note 或 guide"}
	goLabel.Render = func(item transfer.Item) transfer.RenderResult {
		if item.Key == "note" {
			return transfer.RenderResult{
				Label: content.View(input.New(input.Props{Size: "small", Bind: state.Bind(note), Style: semantic.Style{"width": "110px"}, Attrs: templ.Attributes{"aria-label": "穿梭框中的项目备注"}})),
				Value: option.Some("note 项目备注"),
			}
		}
		return transfer.RenderResult{Label: content.View(element.New("strong", element.Props{}, antgo.Text(item.Title))), Value: option.Some(fmt.Sprint(item.Key) + " " + item.Title)}
	}
	goLabel.RenderAction = func(info transfer.ActionInfo) content.Node {
		label := "移入"
		if info.Direction == transfer.Left {
			label = "移出"
		}
		return info.Render(button.Props{ID: "transfer-normal-content-action-" + string(info.Direction), Type: button.Primary, Size: button.Small, Icon: info.Icon, OnClick: event.Do[button.Click](state.Set(actionResult, "已点击“"+label+"”"))}, antgo.Text(label))
	}
	contentExample := column(
		transferViewport(goLabel.Ref.ID(), transfer.New(goLabel)),
		input.New(input.Props{ID: "transfer-normal-content-result", ReadOnly: true, Bind: state.Bind(actionResult), Style: semantic.Style{"width": "100%", "max-width": "280px"}, Attrs: templ.Attributes{"aria-label": "自定义移动按钮最近一次操作"}}),
	)

	configured, _ := makeProps("provider", items, []string{"theme", "form"})
	configured.Status, configured.ShowSearch = "warning", true
	configured.Titles = []content.Node{content.Text("可选功能"), content.Text("已启用")}
	configured.Styles = semantic.Styles{"target.title": {"font-weight": "600"}}
	provider := config.Provider(config.Props{Direction: config.RTL, Transfer: &config.TransferConfig{Config: semantic.Config{Styles: semantic.Styles{"header": {"background": "var(--ant-color-fill-alter)"}, "source.title": {"color": "var(--ant-color-primary)"}}}, SelectionsIcon: providerIcon("ellipsis")}}, transferViewport(configured.Ref.ID(), transfer.New(configured)))

	return []Scenario{
		{ID: "transfer-basic", Title: "基本穿梭与模型", Description: "勾选项目后，使用中间按钮移入或移出；目标和勾选项分别绑定模型。窄屏可在双栏区域横向滚动。", Content: basicContent},
		{ID: "transfer-search", Title: "搜索与禁用项", Description: "两侧分别搜索，灰色项目不可选择或移动。搜索范围外的已选项仍保留。", Content: column(transferViewport(search.Ref.ID(), transfer.New(search)))},
		{ID: "transfer-pagination", Title: "双侧分页", Description: "每侧独立翻页，每页显示四项。顶部下拉菜单可选择当前页、反选当前页，或选择全部过滤结果。", Content: column(transferViewport(paged.Ref.ID(), transfer.New(paged)))},
		{ID: "transfer-one-way", Title: "单向样式与移除", Description: "单向样式只显示移入按钮；点击目标项目行尾的删除按钮，可将它移回待选列表。", Content: column(transferViewport(oneWay.Ref.ID(), transfer.New(oneWay)))},
		{ID: "transfer-content", Title: "Go 内容与自定义操作", Description: "搜索 note 可找到备注输入框，展示内容与 RenderResult.Value 检索文本分开。跨栏会卸载并重建内容；这里用 Bind 保存草稿。自定义真实 Button 的回调先执行，再移动项目。", Content: contentExample},
		{ID: "transfer-provider", Title: "局部配置、RTL 与状态", Description: "Provider 设置 RTL、标题颜色和下拉图标，组件声明 warning 状态及目标标题样式；移动箭头随方向调整。", Content: column(provider)},
	}, nil
}
