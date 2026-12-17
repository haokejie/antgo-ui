package demos

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tabs"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"
	"strconv"
)

const CardTabsLastModel = "card-tabs-last-key"

func cardTabDemosItems(base string) []card.TabItem {
	return []card.TabItem{
		{Key: "a", Label: content.Text("概览"), Body: content.View(input.New(input.Props{ID: base + "-draft", Key: key.String("draft"), DefaultValue: option.Some("切换后保留草稿"), Attrs: templ.Attributes{"aria-label": base + "草稿"}}))},
		{Key: "b", Label: content.Text("详情"), Body: content.Text("标签页中的详细内容")},
		{Key: "c", Label: content.Text("禁用"), Disabled: true},
	}
}

func CardTabsRegion(mode string, changed event.Binding[card.TabChange], clicked event.Binding[tabs.TabClick]) templ.Component {
	if mode == "empty" {
		return antgo.Text("标签卡片已卸载")
	}
	p := card.Props{ID: "card-tabs-region", Key: key.String("tabbed"), Title: content.Text("区域中的标签卡片"), TabList: cardTabDemosItems("card-tabs-region"), Loading: mode == "loading"}
	p.OnTabChange = changed
	if mode == "small" {
		p.Size = card.Small
	}
	if mode == "controlled" {
		p.ActiveTabKey = option.Some("b")
	}
	if mode == "initial-b-default-a" || mode == "initial-b-first" {
		p.ActiveTabKey = option.Some("b")
		if mode == "initial-b-default-a" {
			p.TabProps = &tabs.Props{DefaultActiveKey: option.Some("a")}
		}
	}
	if mode == "initial-a-default-b" || mode == "initial-a-default-a" {
		p.ActiveTabKey = option.Some("a")
		initial := "a"
		if mode == "initial-a-default-b" {
			initial = "b"
		}
		p.TabProps = &tabs.Props{DefaultActiveKey: option.Some(initial)}
	}
	if mode == "controlled-c" {
		p.ActiveTabKey = option.Some("c")
	}
	if mode == "missing-controlled" || mode == "remove-b" {
		p.TabList = []card.TabItem{p.TabList[0], p.TabList[2]}
		if mode == "missing-controlled" {
			p.ActiveTabKey = option.Some("b")
		}
	}
	if mode == "bad" {
		p.TabProps = &tabs.Props{Style: semantic.Style{"color": "red;display:none"}}
	}
	if p.TabProps == nil {
		p.TabProps = &tabs.Props{}
	}
	p.TabProps.OnTabClick = clicked
	return card.New(p, input.New(input.Props{ID: "card-tabs-region-body", Key: key.String("body"), DefaultValue: option.Some("卡片正文草稿"), Attrs: templ.Attributes{"aria-label": "卡片标签区域正文"}}))
}

func CardTabsDemos(changed event.Binding[card.TabChange], tabClicked event.Binding[tabs.TabClick], region event.Binding[input.Change]) []Scenario {
	active := state.New("card-tabs-active", "a")
	last := state.New(CardTabsLastModel, "尚未切换")
	childChanged := state.New("card-tabs-change", "尚未切换")
	clicked := state.New("card-tabs-clicked", "未点击")
	long := []card.TabItem{}
	for i := 1; i <= 12; i++ {
		long = append(long, card.TabItem{Key: strconv.Itoa(i), Label: content.Text("项目 " + strconv.Itoa(i)), Body: content.Text("内容 " + strconv.Itoa(i))})
	}
	return []Scenario{
		{ID: "card-tabs-basic-demo", Title: "带标签页的卡片", Description: "导航和面板复用公开 Tabs；切换标签保留草稿，卡片正文独立呈现。", Content: card.New(card.Props{ID: "card-tabs-basic", Title: content.Text("项目详情"), Extra: content.Text("Card Extra"), TabList: cardTabDemosItems("card-tabs-basic"), TabBarExtraContent: tabs.Extra{Left: content.Text("导航"), Right: content.Text("Tabs Extra")}, Body: content.Text("切换导航不替换这段卡片正文。")})},
		{ID: "card-tabs-controlled-demo", Title: "模型与 Go 通知", Description: "切换标签先触发 TabProps.OnChange，再触发 Card.OnTabChange。重复点击当前标签只触发 OnTabClick。", Content: antgo.Group(button.New(button.Props{ID: "card-tabs-select-b", OnClick: event.Do[button.Click](state.Set(active, "b"))}, antgo.Text("选择详情")), card.New(card.Props{ID: "card-tabs-controlled", TabList: cardTabDemosItems("card-tabs-controlled"), OnTabChange: changed, TabProps: &tabs.Props{BindActiveKey: state.Bind(active), OnChange: event.Do[tabs.Change](state.Set(childChanged, "标签已切换")), OnTabClick: event.Do[tabs.TabClick](state.Set(clicked, "已点击"))}}), input.New(input.Props{ID: "card-tabs-last", Bind: state.Bind(last), ReadOnly: true}), input.New(input.Props{ID: "card-tabs-change", Bind: state.Bind(childChanged), ReadOnly: true}), input.New(input.Props{ID: "card-tabs-clicked", Bind: state.Bind(clicked), ReadOnly: true}))},
		{ID: "card-tabs-loading-demo", Title: "加载与旧标签入口", Description: "Loading 仅替换 Card 正文；旧 Tab 标签仍可用，显式 Label 优先。", Content: card.New(card.Props{ID: "card-tabs-loading", Size: card.Small, Loading: true, TabList: []card.TabItem{{Key: "a", Tab: content.Text("旧标签"), Body: content.Text("加载时导航仍可操作")}, {Key: "b", Tab: content.Text("应被覆盖"), Label: content.Text("新标签"), Body: content.Text("已切换")}}, Body: content.Text("暂不显示的正文")})},
		{ID: "card-tabs-theme-demo", Title: "溢出与动态主题", Content: config.Provider(config.Props{ID: "card-tabs-theme", Theme: &theme.Config{}}, antgo.Group(button.New(button.Props{ID: "card-tabs-dark", OnClick: event.Do[button.Click](config.SetTheme("card-tabs-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}}))}, antgo.Text("暗色与紧凑")), button.New(button.Props{ID: "card-tabs-token", OnClick: event.Do[button.Click](config.SetTheme("card-tabs-theme", theme.Config{Components: map[string]theme.Component{"Card": {Token: theme.Token{"bodyPadding": 32}}, "Tabs": {Token: theme.Token{"inkBarColor": "#722ed1"}}}}))}, antgo.Text("自定义 token")), card.New(card.Props{ID: "card-tabs-overflow", Title: content.Text("溢出导航"), TabList: long, Style: semantic.Style{"width": "100%", "min-width": "0", "max-width": "420px"}, Body: content.Text("More 菜单继承这张卡片的主题。")})))},
		{ID: "card-tabs-region-demo", Title: "标签页与 Region", Description: "同身份保留选择和草稿；controlled 显式值覆盖旧快照，reset 重新初始化。", Wide: true, Content: antgo.Group(input.New(input.Props{ID: "card-tabs-region-mode", OnChange: region, Attrs: templ.Attributes{"aria-label": "标签卡片区域模式"}}), antgo.Region("card-tabs-region-target", CardTabsRegion("initial", changed, tabClicked)))},
	}
}

// CardAsyncDemo contrasts the lifetime of a cached panel with a fresh server draft.
func CardAsyncDemo(mux *http.ServeMux, app *antgo.App) (Scenario, error) {
	add := func(name, label string) (*content.AsyncSource, error) {
		id := "card-async-" + name
		source, err := content.NewAsyncSource("/actions/"+id, id+"-slot", func(context.Context) (templ.Component, error) {
			return input.New(input.Props{
				ID: id + "-draft", DefaultValue: option.Some(label), Attrs: templ.Attributes{"aria-label": label},
			}), nil
		})
		if err == nil {
			mux.Handle("POST "+source.Path(), app.EventHandler(source))
		}
		return source, err
	}
	reload, err := add("reload", "重新加载的草稿")
	if err != nil {
		return Scenario{}, err
	}
	retain, err := add("retain", "保留的草稿")
	if err != nil {
		return Scenario{}, err
	}
	items := []card.TabItem{
		{Key: "home", Label: content.Text("概览"), Body: content.Text("选择标签页加载草稿")},
		{Key: "reload", Label: content.Text("重载"), BodySource: reload, DestroyOnHidden: option.Some(true)},
		{Key: "retain", Label: content.Text("保留"), BodySource: retain},
	}
	for i := 1; i <= 6; i++ {
		n := strconv.Itoa(i)
		items = append(items, card.TabItem{Key: "archive" + n, Label: content.Text("归档 " + n), Body: content.Text("第 " + n + " 期")})
	}
	return Scenario{
		ID: "card-tabs-async-demo", Title: "按需加载标签页",
		Description: "进入标签页时从服务端加载草稿。切走后，「重载」销毁草稿，「保留」再次打开时仍可继续编辑。",
		Content: card.New(card.Props{
			ID: "card-async", Title: content.Text("项目草稿"), TabList: items,
			Style: semantic.Style{"width": "100%", "min-width": "0", "max-width": "420px"},
		}),
	}, nil
}
