package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tabs"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"strconv"
)

func Tabs() []Scenario {
	active := state.New("tabs-model", "a")
	ownedOpen := state.New("tabs-owned-open", false)
	items := func(base string) []tabs.Item {
		return []tabs.Item{{Key: "a", Label: content.Text("概览"), Body: content.View(input.New(input.Props{ID: base + "-input", DefaultValue: option.Some("切换后保留草稿"), Attrs: templ.Attributes{"aria-label": base + "草稿"}}))}, {Key: "b", Label: content.Text("详情"), Body: content.Text("按需挂载，访问后保留正文。")}, {Key: "c", Label: content.Text("禁用"), Disabled: true, Body: content.Text("禁用内容")}}
	}
	long := []tabs.Item{}
	for i := 0; i < 12; i++ {
		long = append(long, tabs.Item{Key: strconv.Itoa(i), Label: content.Text("项目 " + strconv.Itoa(i+1)), Body: content.Text("内容 " + strconv.Itoa(i+1))})
	}
	searchItems := append([]tabs.Item(nil), long...)
	searchItems[10].Disabled = true
	searchPopup := func(info tabs.PopupRenderInfo) content.Node {
		filter := input.New(input.Props{ID: "tabs-find", Placeholder: "搜索隐藏标签", Attrs: templ.Attributes{"aria-label": "搜索隐藏标签"}})
		closeButton := button.New(button.Props{ID: "tabs-dismiss"}, antgo.Text("关闭菜单"))
		return content.View(element.New("div", element.Props{ID: "tabs-find-content", Style: semantic.Style{
			"width": "210px", "padding": "8px", "background": "var(--ant-color-bg-container)",
			"box-shadow": "var(--ant-box-shadow-secondary)", "border-radius": "var(--ant-border-radius-lg)",
		}}, info.Search(filter), info.RestTabs(func(item tabs.Item) content.Node {
			return content.Text("切换到" + item.Label.TextValue())
		}), info.Empty(antgo.Text("没有匹配的标签")), antgo.Text("已折叠 "), info.Count(), antgo.Text(" 项 "), info.OnClose(closeButton)))
	}
	ordered := func(id string, more *tabs.More) templ.Component {
		return config.Provider(config.Props{Tabs: &config.TabsConfig{Config: semantic.Config{Styles: semantic.Styles{"popup.root": {"padding-left": "8px"}}}}}, tabs.New(tabs.Props{ID: id, Items: long, Style: semantic.Style{"max-width": "220px"}, Styles: semantic.Styles{"popup.root": {"padding": "30px"}}, More: more}))
	}
	return []Scenario{
		{ID: "tabs-basic-demo", Title: "基础与键盘操作", Description: "方向键、Home 和 End 移动焦点，Enter 或空格选择。", Content: tabs.New(tabs.Props{ID: "tabs-basic", Items: items("tabs-basic")})},
		{ID: "tabs-fallback-demo", Title: "缺失的初始 key", Description: "首次挂载后按原生规则校正到首项，不触发 OnChange。", Content: tabs.New(tabs.Props{ID: "tabs-fallback", DefaultActiveKey: option.Some("missing"), Items: []tabs.Item{{Key: "a", Label: content.Text("首项"), Body: content.Text("校正后的内容")}, {Key: "b", Label: content.Text("次项"), Body: content.Text("第二项")}}, OnChange: event.Do[tabs.Change](state.Set(active, "b"))})},
		{ID: "tabs-model-demo", Title: "模型与受控状态", Content: antgo.Group(button.New(button.Props{ID: "tabs-model-set", OnClick: event.Do[button.Click](state.Set(active, "b"))}, antgo.Text("选择详情")), tabs.New(tabs.Props{ID: "tabs-model", Items: items("tabs-model"), BindActiveKey: state.Bind(active)}))},
		{ID: "tabs-card-demo", Title: "卡片与可编辑通知", Description: "添加、删除发出通知；业务更新 Items 后才改变列表。", Content: tabs.New(tabs.Props{ID: "tabs-editable", Type: tabs.EditableCard, Items: items("tabs-editable"), OnEdit: event.Do[tabs.Edit](state.Set(active, "b"))})},
		{ID: "tabs-overflow-demo", Title: "溢出导航", Description: "宽度不足时滚动导航，从 More 菜单选择隐藏项目。", Content: tabs.New(tabs.Props{ID: "tabs-overflow", Items: long, Style: semantic.Style{"max-width": "420px", "width": "100%"}})},
		{ID: "tabs-search-demo", Title: "搜索隐藏标签", Description: "打开更多菜单，搜索项目名称，按方向键和回车切换。关闭菜单不会改变当前标签。", Content: tabs.New(tabs.Props{
			ID: "tabs-search", Items: searchItems, Style: semantic.Style{"max-width": "300px"},
			More: &tabs.More{Trigger: []string{"click"}, AutoDestroy: option.Some(true), AutoFocus: option.Some(true), PopupRenderWithInfo: searchPopup},
		})},
		{ID: "tabs-owned-demo", Title: "弹出内容与公开寿命", Description: "显式覆盖 More 内容，重挂载保留同一内容节点、草稿和选择范围。", Content: antgo.Group(button.New(button.Props{ID: "tabs-owned-open-button", OnClick: event.Do[button.Click](state.Set(ownedOpen, true))}, antgo.Text("打开菜单内容")), tabs.New(tabs.Props{ID: "tabs-owned", Items: long, Style: semantic.Style{"max-width": "220px"}, More: &tabs.More{BindVisible: state.Bind(ownedOpen), Overlay: content.View(input.New(input.Props{ID: "tabs-owned-input", DefaultValue: option.Some("菜单草稿"), Attrs: templ.Attributes{"aria-label": "菜单草稿"}}))}}))},
		{ID: "tabs-popup-style-demo", Title: "弹出样式优先级", Description: "Provider 与本地样式按声明层合并；More.Style 的显式空对象替换弹出样式。", Content: antgo.Group(ordered("tabs-popup-order", nil), ordered("tabs-popup-clear", &tabs.More{Style: semantic.Style{}}))},
		{ID: "tabs-vertical-demo", Title: "垂直与 RTL", Content: config.Provider(config.Props{Direction: config.RTL}, tabs.New(tabs.Props{ID: "tabs-vertical", Items: items("tabs-vertical"), Placement: tabs.Start, Style: semantic.Style{"height": "180px"}}))},
		{ID: "tabs-destroy-demo", Title: "销毁隐藏正文", Content: tabs.New(tabs.Props{ID: "tabs-destroy", Items: items("tabs-destroy"), Animated: true, DestroyOnHidden: option.Some(true)})},
		{ID: "tabs-theme-demo", Title: "动态主题与指示线", Content: config.Provider(config.Props{ID: "tabs-theme", Theme: &theme.Config{}}, antgo.Group(button.New(button.Props{ID: "tabs-dark", OnClick: event.Do[button.Click](config.SetTheme("tabs-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}}))}, antgo.Text("暗色与紧凑")), button.New(button.Props{ID: "tabs-token", OnClick: event.Do[button.Click](config.SetTheme("tabs-theme", theme.Config{Components: map[string]theme.Component{"Tabs": {Token: theme.Token{"inkBarColor": "#722ed1", "horizontalItemGutter": 48}}}}))}, antgo.Text("自定义 token")), tabs.New(tabs.Props{ID: "tabs-themed", Items: items("tabs-themed"), Style: semantic.Style{"background-color": "var(--ant-color-bg-container)"}, Indicator: &tabs.Indicator{Size: tabs.IndicatorScale{Factor: .5, Offset: 3}, Align: "end"}})))},
	}
}
