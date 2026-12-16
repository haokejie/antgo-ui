package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/listy"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"net/http"

	"github.com/a-h/templ"
)

const ListyExample = `type Row struct { Key string ` + "`json:\"key\"`" + `; Label string ` + "`json:\"label\"`" + ` }
listy.New(listy.Props[Row]{
    Ref: listy.NewRef("contacts"), Items: rows, RowKey: "key",
    Height: option.Some(240.0), Virtual: option.Some(true),
    ItemRender: func(ctx context.Context, row Row, index int) (content.Node,error) {
        return content.Text(row.Label), nil
    },
})
// 默认非虚拟；需要长列表时显式开启 Virtual。
// 使用 role, ok := listy.ContentRole(ctx) 并确认 ok 后，以 role.PhysicalOwner 派生 Go Input 的实际 ID。
// 组标题和固定标题各有独立物理身份。`

type listyDemoRow struct {
	Key   string `json:"key"`
	Label string `json:"label"`
	Group string `json:"group"`
}

func listyDemoRows(count int) []listyDemoRow {
	rows := make([]listyDemoRow, count)
	for i := range rows {
		rows[i] = listyDemoRow{Key: fmt.Sprintf("row-%02d", i), Label: fmt.Sprintf("Item %02d", i), Group: string(rune('A' + i/5))}
	}
	return rows
}
func listyDemoText(_ context.Context, row listyDemoRow, index int) (content.Node, error) {
	return content.Text(fmt.Sprintf("%s · source %d", row.Label, index)), nil
}
func listyDemoGroup() *listy.Group[listyDemoRow] {
	return &listy.Group[listyDemoRow]{Key: func(row listyDemoRow) any { return row.Group }, Title: func(_ context.Context, v value.Value, rows []listyDemoRow) (content.Node, error) {
		var name string
		if err := v.Decode(&name); err != nil {
			return content.Node{}, err
		}
		return content.Text(fmt.Sprintf("Group %s · %d", name, len(rows))), nil
	}}
}
func listyDemoProps(id string, count int) listy.Props[listyDemoRow] {
	return listy.Props[listyDemoRow]{Ref: listy.NewRef(id), Key: key.String(id), Items: listyDemoRows(count), RowKey: "key", ItemRender: listyDemoText, Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}
}
func listyGoItem(shared state.Ref[string], changed event.Binding[input.Change]) func(context.Context, listyDemoRow, int) (content.Node, error) {
	return func(ctx context.Context, row listyDemoRow, _ int) (content.Node, error) {
		role, ok := listy.ContentRole(ctx)
		if !ok {
			return content.Node{}, fmt.Errorf("listy demo: missing item role")
		}
		id := role.PhysicalOwner + "-draft"
		p := input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some("Seed " + row.Key), OnChange: changed, Attrs: templ.Attributes{"aria-label": "Draft " + row.Key, "data-listy-row": row.Key}, Size: "small", Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}
		children := []templ.Component{input.New(p)}
		if row.Key == "row-00" {
			children = append(children, input.New(input.Props{ID: role.PhysicalOwner + "-bound", Key: key.String(role.PhysicalOwner + "-bound"), Bind: state.Bind(shared), Attrs: templ.Attributes{"aria-label": "Bound row-00"}, Size: "small", Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}))
		}
		return content.View(datepickerNormalColumn(children...)), nil
	}
}
func listyGoGroup() *listy.Group[listyDemoRow] {
	return &listy.Group[listyDemoRow]{Key: func(row listyDemoRow) any { return row.Group }, Title: func(ctx context.Context, v value.Value, _ []listyDemoRow) (content.Node, error) {
		role, ok := listy.ContentRole(ctx)
		if !ok {
			return content.Node{}, fmt.Errorf("listy demo: missing header role")
		}
		var group string
		if err := v.Decode(&group); err != nil {
			return content.Node{}, err
		}
		id := role.PhysicalOwner + "-header"
		return content.View(input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some("Header " + group + " seed"), Attrs: templ.Attributes{"aria-label": "Group draft " + group}, Size: "small", Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}})), nil
	}}
}

func ListyScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	basic := listyDemoProps("listy-normal-basic", 5)
	grouped := listyDemoProps("listy-normal-grouped", 12)
	grouped.Height, grouped.Group = option.Some(220.0), listyDemoGroup()
	for i := range grouped.Items {
		grouped.Items[i].Group = string(rune('A' + i%3))
	}
	virtual := listyDemoProps("listy-normal-virtual", 200)
	virtual.Height, virtual.Virtual = option.Some(240.0), option.Some(true)
	scrolled := state.New("listy-normal-scroll-result", "等待滚动")
	onScroll, err := event.NewEndpoint[event.DOMEvent]("/events/listy/normal/scroll", func(_ context.Context, data event.DOMEvent) (event.Result, error) {
		if data.Type != "scroll" {
			return event.Result{}, fmt.Errorf("listy demo: expected scroll")
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(scrolled, "已收到 scroll"))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(onScroll.Path(), app.EventHandler(onScroll))
	virtual.OnScroll = onScroll.Binding()
	virtualContent := datepickerNormalColumn(listy.New(virtual), input.New(input.Props{ID: "listy-normal-scroll-result", Bind: state.Bind(scrolled), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "Listy scroll result"}, Style: semantic.Style{"width": "100%"}}))
	sticky := listyDemoProps("listy-normal-sticky", 40)
	sticky.Height, sticky.Virtual, sticky.Sticky, sticky.Group = option.Some(240.0), option.Some(true), true, listyDemoGroup()
	ref := listy.NewRef("listy-normal-ref")
	refProps := listyDemoProps(ref.ID(), 30)
	refProps.Height, refProps.Group = option.Some(180.0), listyDemoGroup()
	refContent := datepickerNormalColumn(element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "listy-normal-ref-item", OnClick: event.Do[button.Click](ref.ScrollTo(listy.ScrollOptions{Key: "row-20", Align: "top", Offset: option.Some(0.0)}))}, antgo.Text("跳到 Item 20")), button.New(button.Props{ID: "listy-normal-ref-group", OnClick: event.Do[button.Click](ref.ScrollTo(listy.ScrollOptions{GroupKey: "B", Align: "top"}))}, antgo.Text("跳到 Group B")), button.New(button.Props{ID: "listy-normal-ref-top", OnClick: event.Do[button.Click](ref.ScrollTo(listy.ScrollOptions{Top: option.Some(0.0)}))}, antgo.Text("回到顶部"))), listy.New(refProps))
	custom := listyDemoProps("listy-normal-content", 12)
	custom.Height, custom.Virtual, custom.Sticky, custom.Group = option.Some(240.0), option.Some(true), true, listyGoGroup()
	custom.ItemRender = listyGoItem(state.New("listy-normal-bound", "Bound seed"), event.Binding[input.Change]{})
	body := func(revision string) templ.Component {
		return datepickerNormalColumn(element.New("span", element.Props{ID: "listy-normal-revision"}, antgo.Text("内容版本："+revision)), listy.New(custom))
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/listy/normal/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("listy-normal-region", body("1"))}}, nil
	}, event.WithRegions("listy-normal-region"))
	if err != nil {
		return nil, err
	}
	remove, err := event.NewEndpoint[button.Click]("/actions/listy/normal/remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("listy-normal-region", element.New("span", element.Props{ID: "listy-normal-removed"}, antgo.Text("列表已移除")))}}, nil
	}, event.WithRegions("listy-normal-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	mux.Handle(remove.Path(), app.EventHandler(remove))
	contentDemo := datepickerNormalColumn(element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "listy-normal-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份列表")), button.New(button.Props{ID: "listy-normal-content-bottom", OnClick: event.Do[button.Click](custom.Ref.ScrollTo(listy.ScrollOptions{Key: "row-11", Align: "bottom"}))}, antgo.Text("跳到最后一项")), button.New(button.Props{ID: "listy-normal-content-top", OnClick: event.Do[button.Click](custom.Ref.ScrollTo(0.0))}, antgo.Text("回到首项")), button.New(button.Props{ID: "listy-normal-remove", OnClick: remove.Binding()}, antgo.Text("移除列表"))), antgo.Region("listy-normal-region", body("0")))
	return []Scenario{
		{ID: "listy-basic", Title: "默认普通列表", Description: "默认不启用虚拟滚动，按原始顺序渲染 Go 内容；itemRender 接收数据中的原始索引。", Wide: true, Content: listy.New(basic)},
		{ID: "listy-grouped", Title: "非连续数据分组", Description: "相同分组键的条目聚合到同一组，即使原数据不相邻；组内仍保留原始索引。", Wide: true, Content: listy.New(grouped)},
		{ID: "listy-virtual", Title: "虚拟滚动与原生滚动事件", Description: "200 条数据只挂载当前视口内容，可用滚轮或手势滚动。真实滚动通过 typed Go 事件更新下方提示。", Wide: true, Content: virtualContent},
		{ID: "listy-sticky", Title: "虚拟分组与固定标题", Description: "滚动时当前分组标题固定在列表顶部，靠近下一组时平滑让位；普通标题与固定标题各有独立物理内容身份。", Wide: true, Content: listy.New(sticky)},
		{ID: "listy-ref", Title: "按项目、分组与坐标滚动", Description: "Ref.ScrollTo 支持项目 key、分组 key 和像素坐标，显式零值与对齐偏移保持原语义。", Wide: true, Content: refContent},
		{ID: "listy-content", Title: "真实 Go Input、虚拟生命周期与 Region", Description: "可见 Input 的明确身份在 Region 刷新中保留草稿。虚拟卸载后，未绑定 Input 重挂恢复默认值；绑定模型的首项输入继续保留。组标题与固定标题使用 PhysicalOwner 派生不同 ID。", Wide: true, Content: contentDemo},
	}, nil
}
