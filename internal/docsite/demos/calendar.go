package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/calendar"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"net/http"

	"github.com/a-h/templ"
)

const CalendarExample = `selected, err := date.Date(2026, 11, 12)
if err != nil { return err }
now, err := date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 12})
if err != nil { return err }
calendar.New(calendar.Props{
    DefaultValue: selected,
    Now: now, // 显式基准；未指定 Clock 时保持该快照
    Fullscreen: option.Some(false),
})
// 未指定 Now/Clock 时，本库采用 UTC calendar 域。`

func calendarNormalColumn(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "stretch", "gap": "12px", "width": "100%", "max-width": "100%", "min-width": "0"}}, children...)
}

func calendarNormalMini(child templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"width": "320px", "max-width": "100%", "min-width": "0", "border": "1px solid #f0f0f0", "border-radius": "8px"}}, child)
}

func calendarNormalField(seed, label string, compact bool) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role := calendar.ContentRole(ctx)
		identity := fmt.Sprintf("%s-%s-%s-%s-input", role.Owner, role.Type, role.CellKey, role.Part)
		if role.Part == "header" {
			identity = role.Owner + "-header-input"
		}
		style := semantic.Style{"width": "180px", "max-width": "100%"}
		if compact {
			style = semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0", "padding-inline": "2px", "font-size": "12px"}
		}
		return input.New(input.Props{ID: identity, Key: key.String(identity), DefaultValue: option.Some(seed), Attrs: templ.Attributes{"aria-label": label}, Style: style}).Render(ctx, w)
	})
}

func CalendarScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	selected, err := date.Date(2026, 11, 12)
	if err != nil {
		return nil, err
	}
	now, err := date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 12})
	if err != nil {
		return nil, err
	}
	first, err := date.Date(2026, 11, 5)
	if err != nil {
		return nil, err
	}
	last, err := date.Date(2026, 11, 25)
	if err != nil {
		return nil, err
	}
	december, err := date.Date(2026, 12, 12)
	if err != nil {
		return nil, err
	}
	makeProps := func(name string) calendar.Props {
		id := "calendar-normal-" + name
		return calendar.Props{ID: id, Key: key.String(id), DefaultValue: selected, Now: now, Style: semantic.Style{"width": "100%", "min-width": "0"}}
	}

	basic := makeProps("basic")
	result := state.New("calendar-normal-selection", "尚未选择日期")
	changed, err := event.NewEndpoint[calendar.Select]("/events/calendar/normal/select", func(_ context.Context, e calendar.Select) (event.Result, error) {
		civil, ok := e.Value.Civil()
		if !ok {
			return event.Result{}, fmt.Errorf("calendar demo: selection has no civil date")
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(result, fmt.Sprintf("%04d-%02d-%02d · %s", civil.Year, civil.Month, civil.Day, e.Source)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), app.EventHandler(changed))
	basic.OnSelect = changed.Binding()
	basicContent := calendarNormalColumn(calendar.New(basic), input.New(input.Props{ID: "calendar-normal-selection", Bind: state.Bind(result), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "日历选择结果"}, Style: semantic.Style{"width": "100%", "max-width": "360px"}}))

	mini := makeProps("mini")
	mini.Fullscreen, mini.ShowWeek = option.Some(false), true
	limits := makeProps("limits")
	limits.Fullscreen, limits.ValidRange = option.Some(false), &[2]date.Value{first, last}
	limits.DisabledDate = expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("civil")), expr.Literal("day")), expr.Literal(15))
	year := makeProps("year")
	year.Fullscreen, year.Mode = option.Some(false), option.Some(calendar.Year)
	year.Cells = []calendar.Cell{{Value: selected, Mode: calendar.Year, Content: content.Text("本月计划")}}
	yearContent := config.Provider(config.Props{ID: "calendar-normal-provider", Direction: config.RTL, Calendar: &semantic.Config{Class: "calendar-demo-provider", ClassNames: semantic.ClassNames{"header": "calendar-demo-header", "itemContent": "calendar-demo-content"}, Styles: semantic.Styles{"header": {"font-weight": "600"}, "itemContent": {"color": "#1677ff"}}}}, calendarNormalMini(calendar.New(year)))

	custom := makeProps("content")
	renderer, err := calendar.NewRenderer("/events/calendar/normal/render", custom, calendar.RendererConfig{Version: "calendar-normal@1", CellRender: func(_ context.Context, value date.Value, _ calendar.CellInfo) (content.Node, error) {
		civil, ok := value.Civil()
		if !ok {
			return content.Node{}, fmt.Errorf("calendar demo: cell has no civil date")
		}
		if civil.Day != 12 {
			return content.Text(""), nil
		}
		return content.View(element.New("span", element.Props{Style: semantic.Style{"color": "#1677ff", "font-size": "12px"}}, antgo.Text("待办"))), nil
	}, HeaderRender: func(_ context.Context, info calendar.HeaderInfo) (templ.Component, error) {
		civil, ok := info.Value.Civil()
		if !ok {
			return nil, fmt.Errorf("calendar demo: header has no civil date")
		}
		return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "align-items": "center", "gap": "8px", "padding": "8px", "width": "100%", "min-width": "0", "box-sizing": "border-box"}}, element.New("strong", element.Props{}, antgo.Text(fmt.Sprintf("%d年%d月", civil.Year, civil.Month))), calendarNormalField("Go 头部备注", "日历头部备注", false), button.New(button.Props{Size: "small", OnClick: event.Do[button.Click](info.Change(december))}, antgo.Text("看 12 月")), button.New(button.Props{Size: "small", OnClick: event.Do[button.Click](info.ChangeMode(calendar.Year))}, antgo.Text("切到年视图"))), nil
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))

	region := makeProps("region")
	region.Cells = []calendar.Cell{{Value: selected, Mode: calendar.Month, Content: content.View(calendarNormalField("稿", "格内草稿", true))}}
	body := func(revision string) templ.Component {
		return calendarNormalColumn(element.New("span", element.Props{ID: "calendar-normal-region-revision"}, antgo.Text("内容版本："+revision)), calendar.New(region))
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/calendar/normal/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("calendar-normal-region-host", body("1"))}}, nil
	}, event.WithRegions("calendar-normal-region-host"))
	if err != nil {
		return nil, err
	}
	remove, err := event.NewEndpoint[button.Click]("/actions/calendar/normal/remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("calendar-normal-region-host", element.New("div", element.Props{ID: "calendar-normal-region-removed"}, antgo.Text("日历已移除")))}}, nil
	}, event.WithRegions("calendar-normal-region-host"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	mux.Handle(remove.Path(), app.EventHandler(remove))
	regionContent := calendarNormalColumn(element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "calendar-normal-region-refresh", OnClick: refresh.Binding()}, antgo.Text("更新同身份日历")), button.New(button.Props{ID: "calendar-normal-region-remove", OnClick: remove.Binding()}, antgo.Text("移除日历"))), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region("calendar-normal-region-host", body("0"))))

	return []Scenario{
		{ID: "calendar-basic", Title: "基本日历与选择", Description: "此例显式以 2026-11-12 12:00 的 civil 快照为“今天”，选中日期从 2026-11-12 开始。本库未指定 Now/Clock 时使用 UTC calendar 域，与原生浏览器当地时间默认值不同。", Wide: true, Content: basicContent},
		{ID: "calendar-clock", Title: "跟随浏览器的日历", Description: "首屏使用服务器的时间快照，浏览器接管后按当地日期显示今天。明确选中的日期会保留。", Content: calendarNormalMini(calendar.New(calendar.Props{ID: "calendar-browser", Clock: date.ClockPolicy{Domain: date.ClockBrowser}, Fullscreen: option.Some(false)}))},
		{ID: "calendar-mini", Title: "卡片与周数", Description: "在有限宽度内显示真实年、月 Select 和模式 Radio；增加周号列后仍可选择周行对应的日期。", Content: calendarNormalMini(calendar.New(mini))},
		{ID: "calendar-limits", Title: "日期范围与禁用", Description: "仅允许 2026-11-05 至 2026-11-25，另用同步表达式禁用 15 日；年份与月份选项沿实际边界收敛。", Content: calendarNormalMini(calendar.New(limits))},
		{ID: "calendar-year", Title: "年视图与局部 RTL", Description: "年视图使用共享月份面板，十一月附加真实 Go 内容；局部 RTL、header 和 itemContent 语义配置生效。", Content: yearContent},
		{ID: "calendar-content", Title: "持续 Go 内容与自定义头部", Description: "切换面板时通过真实 HTTP 重新计算单元格与头部。Go 输入框和按钮由公共 HeaderInfo 动作驱动，并保留日期值种类。", Wide: true, Content: calendarNormalColumn(renderer.Calendar())},
		{ID: "calendar-region", Title: "Region 更新与清理", Description: "12 日的格内输入使用明确角色身份；同身份刷新保留草稿与日历状态，移除时清理控件和头部浮层。", Wide: true, Content: regionContent},
	}, nil
}
