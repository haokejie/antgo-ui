package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
	"net/http"

	"github.com/a-h/templ"
)

const DatePickerExample = `now, err := date.Date(2026, 11, 12)
if err != nil { return err }
selected := state.New("appointment", date.Null())
datepicker.New(datepicker.Props{
    Ref: datepicker.NewRef("appointment-date"),
    Bind: state.Bind(selected),
    Now: now, // 显式“今天”与面板基准，不会自动选中
    ValueKind: date.KindDateOnly,
    Placeholder: "选择日期，或输入 YYYY-MM-DD",
})
// 未指定 Now/Clock 时使用 UTC calendar 域；不是浏览器当地时区默认值。

dates := state.New("visit-dates", []date.Value{})
datepicker.Multiple(datepicker.MultipleProps{
    Ref: datepicker.NewMultipleRef("visit-dates-picker"),
    Bind: state.Bind(dates), Now: now, ValueKind: date.KindDateOnly,
    MaxTagCount: "responsive", // 只折叠显示，不裁剪选值
})
// 多选不支持 showTime；Order 默认 true，NeedConfirm 默认 false。

period := state.New("visit-period", (*datepicker.RangeValue)(nil))
datepicker.Range(datepicker.RangeProps{
    Ref: datepicker.NewRangeRef("visit-period-picker"),
    Bind: state.Bind(period), Now: now, ValueKind: date.KindDateOnly,
    AllowEmpty: [2]bool{false, true}, // 可保留空的结束端
})
// RangeValue 是固定两端的日期对，nil 表示整个范围为空。

clockNow, err := date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 12})
if err != nil { return err }
datepicker.Range(datepicker.RangeProps{
    Ref: datepicker.NewRangeRef("visit-datetime"), Now: clockNow,
    ValueKind: date.KindLocalDateTime, Format: "YYYY-MM-DD HH:mm",
    ShowTime: datepicker.RangeTimeOptions{Format: "HH:mm"},
})
timepicker.Range(timepicker.RangeProps{
    Ref: timepicker.NewRangeRef("meeting-period"), Now: clockNow, Format: "HH:mm",
})
// 两种时间范围默认需要确认；日期锚点保留在 local-datetime 端点内。`

func datepickerNormalColumn(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "stretch", "gap": "12px", "width": "100%", "max-width": "100%", "min-width": "0"}}, children...)
}

func datepickerNormalFrame(child templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"width": "360px", "max-width": "100%", "min-width": "0"}}, child)
}

func datepickerNormalLabel(label string, child templ.Component) templ.Component {
	return datepickerNormalColumn(element.New("span", element.Props{}, antgo.Text(label)), datepickerNormalFrame(child))
}

func datepickerNormalText(v date.Value) string {
	if c, ok := v.Civil(); ok {
		return fmt.Sprintf("%04d-%02d-%02d", c.Year, c.Month, c.Day)
	}
	return "尚未选择"
}

func datepickerNormalFooter() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role := datepicker.ContentRole(ctx)
		id := role.Owner + "-footer-note"
		return input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some("Go 页脚备注"), Attrs: templ.Attributes{"aria-label": "日期面板备注"}, Size: "small", Style: semantic.Style{"width": "100%", "min-width": "0"}}).Render(ctx, w)
	})
}

type datepickerNormalFormValues struct {
	Appointment date.Value `json:"appointment"`
}

func DatePickerScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	now, err := date.Date(2026, 11, 12)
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
	makeProps := func(name string) datepicker.Props {
		id := "datepicker-normal-" + name
		return datepicker.Props{Ref: datepicker.NewRef(id), Key: key.String(id), Now: now, ValueKind: date.KindDateOnly, Placeholder: "选择日期，或输入 YYYY-MM-DD", Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}
	}
	selected := state.New("datepicker-normal-selected", date.Null())
	result := state.New("datepicker-normal-result", "尚未选择")
	changed, err := event.NewEndpoint[datepicker.Change]("/events/datepicker/normal/change", func(_ context.Context, data datepicker.Change) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(result, datepickerNormalText(data.Value)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), app.EventHandler(changed))
	basic := makeProps("basic")
	basic.Bind, basic.OnChange = state.Bind(selected), changed.Binding()
	basicContent := datepickerNormalFrame(datepickerNormalColumn(datepicker.New(basic), input.New(input.Props{ID: "datepicker-normal-result", Bind: state.Bind(result), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "已提交日期"}, Style: semantic.Style{"width": "100%"}})))

	var formats []templ.Component
	for i, size := range []config.Size{"small", "middle", "large"} {
		p := makeProps("format-" + string(size))
		p.DefaultValue, p.Size = now, size
		p.Format, p.Placeholder = []string{"YYYY/MM/DD", "YYYY-MM-DD"}, "YYYY/MM/DD 或 YYYY-MM-DD"
		if i == 1 {
			p.Variant = config.Filled
		}
		if i == 2 {
			p.Variant, p.Status = config.Underlined, "warning"
		}
		formats = append(formats, datepickerNormalLabel(string(size), datepicker.New(p)))
	}
	limits := makeProps("limits")
	limits.DefaultValue, limits.MinDate, limits.MaxDate, limits.NeedConfirm = now, first, last, option.Some(true)
	limits.DisabledDate = expr.Call("equal", expr.Get(expr.Get(expr.Get(expr.Value(), expr.Literal("date")), expr.Literal("civil")), expr.Literal("day")), expr.Literal(15))

	local := makeProps("provider")
	local.DefaultValue, local.Prefix = now, content.Text("日期")
	local.ClassNames = semantic.ClassNames{"popup": "datepicker-local-popup", "input": "datepicker-local-input"}
	local.Styles = semantic.Styles{"popup.root": {"color": "rgb(30, 60, 90)"}, "input": {"letter-spacing": "0.2px"}}
	local.PopupStyle = semantic.Style{"border-radius": "10px"}
	provider := config.Provider(config.Props{ID: "datepicker-normal-provider-scope", Direction: config.RTL, DatePicker: &config.DatePickerConfig{Config: semantic.Config{Class: "datepicker-demo-provider", ClassNames: semantic.ClassNames{"popup": "datepicker-provider-popup"}, Styles: semantic.Styles{"popup.root": {"border": "3px solid rgb(120, 60, 30)"}, "popup.header": {"font-weight": "600"}}}, Variant: config.Filled, AllowClear: config.InputClearOptions{}}}, datepickerNormalFrame(datepicker.New(local)))

	custom := makeProps("content")
	custom.DefaultValue = now
	renderer, err := datepicker.NewRenderer("/actions/datepicker/normal/render", custom, datepicker.RendererConfig{Version: "datepicker-normal@1", CellRender: func(_ context.Context, value date.Value, info datepicker.CellInfo) (content.Node, error) {
		civil, ok := value.Civil()
		if !ok {
			return content.Node{}, fmt.Errorf("datepicker demo: missing civil cell")
		}
		if info.Type != datepicker.Date || civil.Day != 12 {
			return content.View(info.Origin()), nil
		}
		return content.View(element.New("div", element.Props{Style: semantic.Style{"position": "relative"}}, info.Origin(), element.New("span", element.Props{Attrs: templ.Attributes{"aria-label": "待办日期"}, Style: semantic.Style{"position": "absolute", "bottom": "0", "left": "50%", "width": "4px", "height": "4px", "border-radius": "50%", "background": "#1677ff"}}))), nil
	}, RenderExtraFooter: func(context.Context, datepicker.PanelMode) (content.Node, error) {
		return content.View(datepickerNormalFooter()), nil
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))

	formRef := form.NewRef("datepicker-normal-form", option.Some(datepickerNormalFormValues{Appointment: date.Null()}))
	finish, err := event.NewEndpoint[form.Submit[datepickerNormalFormValues]]("/actions/datepicker/normal/form-finish", func(_ context.Context, data form.Submit[datepickerNormalFormValues]) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-normal-form-result", element.New("output", element.Props{ID: "datepicker-normal-form-output", Attrs: templ.Attributes{"aria-live": "polite"}}, antgo.Text("已提交："+datepickerNormalText(data.Values.Appointment)+" · "+string(data.Values.Appointment.Kind()))))}}, nil
	}, event.WithRegions("datepicker-normal-form-result"))
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))
	field := makeProps("form-field")
	field.PreserveInvalidOnBlur = true
	formBody := func(revision string) templ.Component {
		actual := form.New(form.Props[datepickerNormalFormValues]{Ref: formRef, Layout: "vertical", OnFinish: finish.Binding()}, form.Item(form.ItemProps{Name: form.Path("appointment"), Label: "预约日期", HasFeedback: option.Some(true), Rules: []form.Rule{{Type: "date", Required: option.Some(true), Message: "请选择预约日期"}}}, datepicker.New(field)), element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "datepicker-normal-form-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("提交日期")), button.New(button.Props{ID: "datepicker-normal-form-reset", HTMLType: button.Reset}, antgo.Text("重置"))))
		return datepickerNormalColumn(element.New("span", element.Props{ID: "datepicker-normal-form-revision"}, antgo.Text("内容版本："+revision)), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, actual))
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/datepicker/normal/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-normal-form-region", formBody("1"))}}, nil
	}, event.WithRegions("datepicker-normal-form-region"))
	if err != nil {
		return nil, err
	}
	remove, err := event.NewEndpoint[button.Click]("/actions/datepicker/normal/remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-normal-form-region", element.New("span", element.Props{ID: "datepicker-normal-form-removed"}, antgo.Text("日期表单已移除")))}}, nil
	}, event.WithRegions("datepicker-normal-form-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	mux.Handle(remove.Path(), app.EventHandler(remove))
	formContent := datepickerNormalFrame(datepickerNormalColumn(element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "datepicker-normal-form-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份内容")), button.New(button.Props{ID: "datepicker-normal-form-remove", OnClick: remove.Binding()}, antgo.Text("移除表单"))), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region("datepicker-normal-form-region", formBody("0"))), antgo.Region("datepicker-normal-form-result", element.New("output", element.Props{ID: "datepicker-normal-form-output"}, antgo.Text("尚未提交")))))
	datetimeNow, err := timepickerNormalValue(12, 34, 56, 0)
	if err != nil {
		return nil, err
	}
	datetimeValue := state.New("datepicker-normal-datetime-value", date.Null())
	datetimeResult := state.New("datepicker-normal-datetime-result", "尚未选择")
	datetimeChanged, err := event.NewEndpoint[datepicker.Change]("/events/datepicker/normal/datetime", func(_ context.Context, data datepicker.Change) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(datetimeResult, timepickerNormalText(data.Value)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(datetimeChanged.Path(), app.EventHandler(datetimeChanged))
	datetime := datepicker.Props{Ref: datepicker.NewRef("datepicker-normal-datetime"), Key: key.String("datepicker-normal-datetime"), Bind: state.Bind(datetimeValue), Now: datetimeNow, ValueKind: date.KindLocalDateTime, Format: "YYYY-MM-DD HH:mm:ss", ShowTime: datepicker.TimeOptions{MinuteStep: option.Some(5), DefaultOpenValue: datetimeNow}, OnChange: datetimeChanged.Binding(), Placeholder: "选择日期和时间", Style: semantic.Style{"width": "100%", "max-width": "100%"}, Styles: semantic.Styles{"popup.container": {"max-width": "calc(100vw - 80px)", "overflow-x": "auto"}}}
	datetimeContent := datepickerNormalFrame(datepickerNormalColumn(datepicker.New(datetime), input.New(input.Props{ID: "datepicker-normal-datetime-result", Bind: state.Bind(datetimeResult), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "已提交日期时间"}, Style: semantic.Style{"width": "100%"}})))

	multiple, err := datepickerMultipleScenarios(mux, app, now)
	if err != nil {
		return nil, err
	}
	ranges, err := datepickerRangeScenarios(mux, app, now)
	if err != nil {
		return nil, err
	}
	return append(append([]Scenario{
		{ID: "datepicker-basic", Title: "单日期输入与模型", Description: "初始不选日期，点击面板或输入 YYYY-MM-DD 后确认。清空会把模型设为 null。此例显式使用 2026-11-12 快照作为今天；未指定 Now/Clock 时，本库采用 UTC calendar 域，与原生浏览器当地时间默认值不同。", Content: basicContent},
		{ID: "datepicker-display", Title: "周数、悬停与导航图标", Description: "日期模式显示周数。悬停时保留原输入，点击后再选择日期。可切换月份或年份，范围选择器的两侧使用相同的自定义图标。", Content: datepickerNormalColumn(
			datepickerNormalLabel("按日选择", datepicker.New(datepicker.Props{ID: "date-display", Now: now, DefaultValue: now, ShowWeek: option.Some(true), PreviewValue: option.Some(false), PrevIcon: content.Text("前月"), NextIcon: content.Text("后月"), SuperPrevIcon: content.View(icons.DoubleLeftOutlined()), SuperNextIcon: content.View(icons.DoubleRightOutlined())})),
			datepickerNormalLabel("按周选择，隐藏周数", datepicker.New(datepicker.Props{ID: "date-week", Now: now, Picker: datepicker.Week, ShowWeek: option.Some(false)})),
			datepickerNormalLabel("日期范围", datepicker.Range(datepicker.RangeProps{ID: "date-range-display", Now: now, ShowWeek: option.Some(true), PreviewValue: option.Some(false), PrevIcon: content.View(icons.LeftOutlined()), NextIcon: content.View(icons.RightOutlined()), SuperPrevIcon: content.View(icons.DoubleLeftOutlined()), SuperNextIcon: content.View(icons.DoubleRightOutlined())})),
			datepickerNormalLabel("多选日期", datepicker.Multiple(datepicker.MultipleProps{ID: "date-multiple-display", Now: now, ShowWeek: option.Some(true), PreviewValue: option.Some(false)})),
		)},
		{ID: "datepicker-clock", Title: "不同时区的今天", Description: "面板按浏览器所在时区或指定业务时区计算今天。选择的日期保持原值。", Content: datepickerNormalColumn(
			datepickerNormalLabel("浏览器时区", datepicker.New(datepicker.Props{ID: "date-browser", Clock: date.ClockPolicy{Domain: date.ClockBrowser}})),
			datepickerNormalLabel("上海时间", datepicker.New(datepicker.Props{ID: "date-shanghai", Clock: date.ClockPolicy{Domain: date.ClockZone, Zone: "Asia/Shanghai"}})),
			datepickerNormalLabel("浏览器时区的日期范围", datepicker.Range(datepicker.RangeProps{ID: "date-browser-range", Clock: date.ClockPolicy{Domain: date.ClockBrowser}})),
		)},
		{ID: "datepicker-format", Title: "严格格式、尺寸与变体", Description: "首个格式用于展示，同时接受 YYYY/MM/DD 和 YYYY-MM-DD 两种严格输入。示例依次展示 small、middle、large，以及 outlined、filled 和 underlined。", Content: datepickerNormalColumn(formats...)},
		{ID: "datepicker-limits", Title: "日期边界与确认", Description: "允许 2026-11-05 至 2026-11-25，另禁用 15 日。先在面板选择，再点击确定按钮提交；面板游标与最终选值分开维护。", Content: datepickerNormalFrame(datepicker.New(limits))},
		{ID: "datepicker-provider", Title: "局部 RTL 与语义配置", Description: "局部 Provider 设置 filled 与浮层样式；本地 popup.root 字典整体覆盖 Provider 的同部位字典，最后叠加 PopupStyle。popup 字符串类名与 popup.root 语义一致。", Content: provider},
		{ID: "datepicker-content", Title: "持续 Go 单元格与页脚", Description: "12 日显示待办标记，页脚是真实 Go Input。打开或切换面板时通过显式 HTTP Renderer 重新准备当前面板内容，默认导航仍使用真实日期面板。", Content: datepickerNormalFrame(renderer.DatePicker())},
		{ID: "datepicker-form", Title: "Form、原子日期与 Region", Description: "Form 用 type=date 校验原子日期值并向 Go 提交 date.Value。明确身份的 Region 更新保留字段草稿与交互状态，移除时清理日期浮层。", Content: formContent},
		{ID: "datepicker-time", Title: "日期与时间联动", Description: "ShowTime 把日期面板与真实时间列放在同一浮层，默认需要确定；切换日期会保留已选时分秒。此例返回 local-datetime，时间面板按五分钟步长选择，窄屏可横向滚动面板。", Wide: true, Content: datetimeContent},
	}, multiple...), ranges...), nil
}
