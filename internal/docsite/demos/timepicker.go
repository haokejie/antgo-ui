package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/timepicker"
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
	"github.com/haokejie/antgo-ui/value"
	"io"
	"net/http"

	"github.com/a-h/templ"
)

const TimePickerExample = `now, err := date.Local(date.Civil{
    Year: 2026, Month: 11, Day: 12,
    Hour: 12, Minute: 34, Second: 56,
})
if err != nil { return err }
selected := state.New("meeting-time", date.Null())
timepicker.New(timepicker.Props{
    Ref: timepicker.NewRef("meeting-time"),
    Bind: state.Bind(selected),
    Now: now, // 显式时间快照，不自动选值
    Format: "HH:mm:ss",
    MinuteStep: option.Some(5),
})
// 时间值保留日期锚点；默认需要确认，可用 NeedConfirm: option.Some(false) 关闭。
period := state.New[*timepicker.RangeValue]("meeting-period", nil)
timepicker.Range(timepicker.RangeProps{
    Ref: timepicker.NewRangeRef("meeting-period"),
    Bind: state.Bind(period),
    Format: "HH:mm",
    ShowSecond: option.Some(false),
})`

func timepickerNormalValue(hour, minute, second, millisecond int) (date.Value, error) {
	return date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: hour, Minute: minute, Second: second, Millisecond: millisecond})
}

func timepickerNormalText(v date.Value) string {
	c, ok := v.Civil()
	if !ok {
		return "尚未选择"
	}
	return fmt.Sprintf("%04d-%02d-%02d %02d:%02d:%02d.%03d", c.Year, c.Month, c.Day, c.Hour, c.Minute, c.Second, c.Millisecond)
}

func timepickerNormalProps(name string, now date.Value) timepicker.Props {
	id := "timepicker-normal-" + name
	return timepicker.Props{Ref: timepicker.NewRef(id), Key: key.String(id), Now: now, ValueKind: date.KindLocalDateTime, Placeholder: "选择或输入时间", Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}
}

func timepickerNormalFooter() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		r := timepicker.ContentRole(ctx)
		id := r.Owner + "-footer-note"
		return input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some("Go 时间备注"), Size: "small", Attrs: templ.Attributes{"aria-label": "时间面板备注"}, Style: semantic.Style{"width": "100%", "min-width": "0"}}).Render(ctx, w)
	})
}

type timepickerNormalFormValues struct {
	Meeting date.Value `json:"meeting"`
}

func TimePickerScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	now, err := timepickerNormalValue(12, 34, 56, 0)
	if err != nil {
		return nil, err
	}
	selected, err := timepickerNormalValue(14, 30, 40, 200)
	if err != nil {
		return nil, err
	}
	result := state.New("timepicker-normal-result", "尚未选择")
	changed, err := event.NewEndpoint[timepicker.Change]("/events/timepicker/normal/change", func(_ context.Context, data timepicker.Change) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(result, timepickerNormalText(data.Value)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), app.EventHandler(changed))
	basic := timepickerNormalProps("basic", now)
	basic.Bind, basic.OnChange = state.Bind(state.New("timepicker-normal-selected", date.Null())), changed.Binding()
	basicContent := datepickerNormalFrame(datepickerNormalColumn(timepicker.New(basic), input.New(input.Props{ID: "timepicker-normal-result", Bind: state.Bind(result), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "已提交时间及日期锚点"}, Style: semantic.Style{"width": "100%"}})))

	twelve := timepickerNormalProps("twelve", now)
	twelve.DefaultValue, twelve.Format, twelve.Use12Hours = selected, "hh:mm A", option.Some(true)
	twelve.MinuteStep = option.Some(15)
	precise := timepickerNormalProps("precise", now)
	precise.DefaultValue, precise.Format = selected, "HH:mm:ss.SSS"
	precise.ShowMillisecond, precise.MillisecondStep = option.Some(true), option.Some(100)

	disabled := timepickerNormalProps("disabled", now)
	disabled.DefaultValue, disabled.Format = selected, "HH:mm"
	disabled.HourStep, disabled.MinuteStep, disabled.HideDisabledOptions = option.Some(2), option.Some(15), true
	disabled.DisabledTime = timepicker.DisabledTime{Hours: expr.Literal([]int{0, 2, 4, 6, 8}), Minutes: expr.If(expr.Call("equal", expr.Get(expr.Value(), expr.Literal("hour")), expr.Literal(14)), expr.Literal([]int{15, 45}), expr.Literal([]int{}))}
	readOnly := timepickerNormalProps("readonly", now)
	readOnly.DefaultValue, readOnly.InputReadOnly, readOnly.AllowClear = selected, true, false

	scroll := timepickerNormalProps("scroll", now)
	scroll.DefaultValue, scroll.ChangeOnScroll, scroll.SecondStep = selected, true, option.Some(5)
	scroll.MinuteStep, scroll.NeedConfirm = option.Some(5), option.Some(false)
	scroll.OnChange = changed.Binding()

	custom := timepickerNormalProps("content", now)
	custom.DefaultValue, custom.Format = selected, "HH:mm"
	custom.Prefix = content.Text("时间")
	custom.ClassNames = semantic.ClassNames{"popup": "timepicker-demo-popup", "input": "timepicker-demo-input"}
	custom.Styles = semantic.Styles{"popup.root": {"color": "rgb(30, 60, 90)"}}
	renderer, err := timepicker.NewRenderer("/actions/timepicker/normal/render", custom, timepicker.RendererConfig{Version: "timepicker-normal@1", CellRender: func(_ context.Context, unit value.Value, info timepicker.TimeCellInfo) (content.Node, error) {
		if info.SubType != timepicker.Hour {
			return content.View(info.Origin()), nil
		}
		number, err := unit.Float64()
		if err != nil {
			return content.Node{}, err
		}
		if number != 14 {
			return content.View(info.Origin()), nil
		}
		return content.View(element.New("div", element.Props{Style: semantic.Style{"position": "relative"}}, info.Origin(), element.New("span", element.Props{Attrs: templ.Attributes{"aria-label": "建议时段"}, Style: semantic.Style{"position": "absolute", "right": "2px", "top": "2px", "width": "4px", "height": "4px", "border-radius": "50%", "background": "#1677ff"}}))), nil
	}, RenderExtraFooter: func(context.Context, datepicker.PanelMode) (content.Node, error) {
		return content.View(timepickerNormalFooter()), nil
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	providerContent := config.Provider(config.Props{ID: "timepicker-normal-provider", Direction: config.RTL, TimePicker: &config.TimePickerConfig{Config: semantic.Config{Class: "timepicker-demo-provider", ClassNames: semantic.ClassNames{"input": "timepicker-provider-input", "popup.item": "timepicker-provider-item"}, Styles: semantic.Styles{"popup.root": {"border": "3px solid rgb(120, 60, 30)"}, "popup.footer": {"font-weight": "500"}}}, Variant: config.Filled, AllowClear: config.InputClearOptions{}}}, datepickerNormalFrame(renderer.TimePicker()))

	ref := form.NewRef("timepicker-normal-form", option.Some(timepickerNormalFormValues{Meeting: date.Null()}))
	finish, err := event.NewEndpoint[form.Submit[timepickerNormalFormValues]]("/actions/timepicker/normal/form-finish", func(_ context.Context, data form.Submit[timepickerNormalFormValues]) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("timepicker-normal-form-result", element.New("output", element.Props{ID: "timepicker-normal-form-output", Attrs: templ.Attributes{"aria-live": "polite"}}, antgo.Text("已提交："+timepickerNormalText(data.Values.Meeting)+" · "+string(data.Values.Meeting.Kind()))))}}, nil
	}, event.WithRegions("timepicker-normal-form-result"))
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))
	field := timepickerNormalProps("form-field", now)
	field.Format, field.PreserveInvalidOnBlur = "HH:mm:ss", true
	formBody := func(revision string) templ.Component {
		actual := form.New(form.Props[timepickerNormalFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding()}, form.Item(form.ItemProps{Name: form.Path("meeting"), Label: "会议时间", HasFeedback: option.Some(true), Rules: []form.Rule{{Type: "date", Required: option.Some(true), Message: "请选择会议时间"}}}, timepicker.New(field)), element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "timepicker-normal-form-submit", Type: button.Primary, HTMLType: button.Submit}, antgo.Text("提交时间")), button.New(button.Props{ID: "timepicker-normal-form-reset", HTMLType: button.Reset}, antgo.Text("重置"))))
		return datepickerNormalColumn(element.New("span", element.Props{ID: "timepicker-normal-form-revision"}, antgo.Text("内容版本："+revision)), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, actual))
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/timepicker/normal/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("timepicker-normal-form-region", formBody("1"))}}, nil
	}, event.WithRegions("timepicker-normal-form-region"))
	if err != nil {
		return nil, err
	}
	remove, err := event.NewEndpoint[button.Click]("/actions/timepicker/normal/remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("timepicker-normal-form-region", element.New("span", element.Props{ID: "timepicker-normal-form-removed"}, antgo.Text("时间表单已移除")))}}, nil
	}, event.WithRegions("timepicker-normal-form-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	mux.Handle(remove.Path(), app.EventHandler(remove))
	formContent := datepickerNormalFrame(datepickerNormalColumn(element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "timepicker-normal-form-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份内容")), button.New(button.Props{ID: "timepicker-normal-form-remove", OnClick: remove.Binding()}, antgo.Text("移除表单"))), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region("timepicker-normal-form-region", formBody("0"))), antgo.Region("timepicker-normal-form-result", element.New("output", element.Props{ID: "timepicker-normal-form-output"}, antgo.Text("尚未提交")))))
	return []Scenario{
		{ID: "timepicker-basic", Title: "时间输入、模型与确认", Description: "初始不选值，输入 HH:mm:ss 或在面板选取，再点击确定。下方显示带日期锚点的 local-datetime 值。此例显式使用 2026-11-12 12:34:56 快照；未指定 Now/Clock 时采用 UTC calendar 域，与原生浏览器当地时区默认值不同。", Content: basicContent},
		{ID: "timepicker-preview", Title: "悬停时保留输入", Description: "鼠标经过时间列时输入值保持不变，点击时间项后可确认新值。", Content: datepickerNormalColumn(
			datepickerNormalLabel("单个时间", timepicker.New(timepicker.Props{ID: "time-preview", Now: now, DefaultValue: selected, PreviewValue: option.Some(false)})),
			datepickerNormalLabel("时间范围", timepicker.Range(timepicker.RangeProps{ID: "time-range-preview", Now: now, PreviewValue: option.Some(false)})),
		)},
		{ID: "timepicker-clock", Title: "业务时区的当前时间", Description: "点击此刻可查看纽约当地时间，按当地夏令时规则计算。", Content: datepickerNormalFrame(timepicker.New(timepicker.Props{ID: "time-new-york", Clock: date.ClockPolicy{Domain: date.ClockZone, Zone: "America/New_York"}, ShowNow: option.Some(true)}))},
		{ID: "timepicker-columns", Title: "十二小时制与毫秒", Description: "十二小时制增加上午、下午列；另一示例显式展示毫秒，并按 100 毫秒步长生成选项。输入格式与显示列沿同一个配置解析。", Content: datepickerNormalColumn(datepickerNormalLabel("十二小时制 · 15 分钟", timepicker.New(twelve)), datepickerNormalLabel("时分秒与毫秒", timepicker.New(precise)))},
		{ID: "timepicker-disabled", Title: "步长、禁用与只读输入", Description: "两小时与十五分钟步长；隐藏禁用的凌晨时段，14 点时另禁用 15、45 分钟。只读输入示例仍可使用面板，关闭清除按钮。", Content: datepickerNormalColumn(datepickerNormalLabel("禁用选项随小时变化", timepicker.New(disabled)), datepickerNormalLabel("禁止键入，允许面板选择", timepicker.New(readOnly)))},
		{ID: "timepicker-scroll", Title: "滚动选择", Description: "滚动任一时间列，停下后选中最近的可用项。此例显式关闭确认按钮，可用 Enter 或移开焦点完成提交。", Content: datepickerNormalFrame(timepicker.New(scroll))},
		{ID: "timepicker-content", Title: "Go 单元格、页脚与局部配置", Description: "14 点带有 Go 标记，页脚是真实 Go Input；面板内容通过显式 HTTP Renderer 持续准备。局部 RTL、filled 和九个语义部位共用 DatePicker 的主题与资源。", Content: providerContent},
		{ID: "timepicker-form", Title: "Form、日期锚点与 Region", Description: "Form 以 type=date 校验原子时间值，向 Go 提交时保留年月日和时分秒。同身份 Region 刷新保留草稿与交互状态，移除时清理时间浮层。", Content: formContent},
	}, nil
}
