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
	"io"
	"net/http"

	"github.com/a-h/templ"
)

type datepickerRangeFormValues struct {
	Period *datepicker.RangeValue `json:"period"`
}

func datepickerRangeDates() (map[int]date.Value, error) {
	values := make(map[int]date.Value)
	for _, day := range []int{5, 12, 13, 17, 18, 25, 30} {
		value, err := date.Date(2026, 11, day)
		if err != nil {
			return nil, err
		}
		values[day] = value
	}
	return values, nil
}

func datepickerRangePair(start, end date.Value) *datepicker.RangeValue {
	return &datepicker.RangeValue{start, end}
}

func datepickerRangeText(pair *datepicker.RangeValue) string {
	if pair == nil {
		return "null（已清空）"
	}
	label := func(value date.Value) string {
		if value.IsNull() {
			return "空"
		}
		if value.IsUndefined() {
			return "未指定"
		}
		if value.Kind() == date.KindDateOnly {
			return datepickerNormalText(value)
		}
		return timepickerNormalText(value)
	}
	return "[" + label(pair[0]) + ", " + label(pair[1]) + "]"
}

func datepickerRangeFromLimit() expr.Expression {
	info := expr.Get(expr.Value(), expr.Literal("info"))
	current := expr.Get(expr.Value(), expr.Literal("date"))
	from := expr.Call("coalesce", expr.Get(info, expr.Literal("from")), current)
	day := func(value expr.Expression) expr.Expression {
		return expr.Get(expr.Get(value, expr.Literal("civil")), expr.Literal("day"))
	}
	difference := expr.Call("subtract", day(current), day(from))
	return expr.Call("or", expr.Call("greater", difference, expr.Literal(6)), expr.Call("less", difference, expr.Literal(-6)))
}

func datepickerRangeFooter(seed string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		id := datepicker.ContentRole(ctx).Owner + "-range-footer"
		return input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some(seed), Attrs: templ.Attributes{"aria-label": "range footer draft"}, Size: "small", Style: semantic.Style{"width": "100%", "max-width": "140px", "min-width": "0"}}).Render(ctx, w)
	})
}

func datepickerRangeCell(ctx context.Context, value date.Value, info datepicker.CellInfo) (content.Node, error) {
	civil, ok := value.Civil()
	if !ok {
		return content.Node{}, fmt.Errorf("range demo: expected civil cell")
	}
	if info.Type != datepicker.Date || civil.Day != 30 {
		return content.View(info.Origin()), nil
	}
	role := datepicker.ContentRole(ctx)
	id := fmt.Sprintf("%s-cell-%d-%s", role.Owner, role.PanelIndex, role.CellKey)
	return content.View(element.New("div", element.Props{Attrs: templ.Attributes{"data-range-cell": datepickerNormalText(value)}}, info.Origin(), input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some("Cell seed"), Attrs: templ.Attributes{"aria-label": "range cell draft"}, Size: "small", Style: semantic.Style{"width": "100%", "max-width": "48px", "min-width": "0", "padding-inline": "2px"}}))), nil
}

func datepickerRangeScenarios(mux *http.ServeMux, app *antgo.App, now date.Value) ([]Scenario, error) {
	days, err := datepickerRangeDates()
	if err != nil {
		return nil, err
	}
	makeProps := func(name string) datepicker.RangeProps {
		id := "datepicker-normal-range-" + name
		return datepicker.RangeProps{Ref: datepicker.NewRangeRef(id), Key: key.String(id), Now: now, ValueKind: date.KindDateOnly, Placeholder: option.Some([2]string{"开始日期", "结束日期"}), Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}, Styles: semantic.Styles{"popup.container": {"max-width": "calc(100vw - 80px)", "overflow-x": "auto"}}}
	}
	value := state.New("datepicker-normal-range-value", (*datepicker.RangeValue)(nil))
	result := state.New("datepicker-normal-range-result", "尚未选择")
	changed, err := event.NewEndpoint[datepicker.RangeChange]("/events/datepicker/normal/range-change", func(_ context.Context, data datepicker.RangeChange) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(result, datepickerRangeText(data.Value)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), app.EventHandler(changed))
	basic := makeProps("basic")
	basic.Ref = basic.Ref.WithInputIDs("booking-arrival", "booking-departure")
	basic.Bind, basic.OnChange = state.Bind(value), changed.Binding()
	confirmed := makeProps("confirmed")
	confirmed.DefaultValue, confirmed.NeedConfirm = option.Some(datepickerRangePair(days[12], days[17])), option.Some(true)
	basicContent := datepickerNormalColumn(datepickerNormalLabel("选择开始与结束日期", datepicker.Range(basic)), datepickerNormalFrame(input.New(input.Props{ID: "datepicker-normal-range-result", Bind: state.Bind(result), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "已提交日期范围"}, Style: semantic.Style{"width": "100%"}})), datepickerNormalLabel("逐端确认：开始端确定后切到结束端，再确定提交", datepicker.Range(confirmed)))
	clockNow, err := timepickerNormalValue(12, 34, 0, 0)
	if err != nil {
		return nil, err
	}
	clockStart, err := timepickerNormalValue(14, 30, 0, 0)
	if err != nil {
		return nil, err
	}
	clockEnd, err := timepickerNormalValue(16, 45, 0, 0)
	if err != nil {
		return nil, err
	}
	datetimeEnd, err := date.Local(date.Civil{Year: 2026, Month: 11, Day: 13, Hour: 16, Minute: 45})
	if err != nil {
		return nil, err
	}
	clockText := func(pair *datepicker.RangeValue, includeDate bool) string {
		if pair == nil {
			return "尚未选择"
		}
		labels := [2]string{}
		for index, value := range *pair {
			civil, ok := value.Civil()
			if !ok {
				return "端点为空"
			}
			labels[index] = fmt.Sprintf("%02d:%02d", civil.Hour, civil.Minute)
			if includeDate {
				labels[index] = fmt.Sprintf("%04d-%02d-%02d ", civil.Year, civil.Month, civil.Day) + labels[index]
			}
		}
		return labels[0] + " → " + labels[1]
	}
	for _, example := range []struct {
		name, label string
		pair        *datepicker.RangeValue
		dateTime    bool
	}{
		{"datetime", "日期与时间范围", datepickerRangePair(clockStart, datetimeEnd), true},
		{"clock", "TimePicker.Range 时间范围", datepickerRangePair(clockStart, clockEnd), false},
	} {
		model := state.New("datepicker-normal-range-"+example.name+"-value", example.pair)
		responseModel := state.New("datepicker-normal-range-"+example.name+"-result", clockText(example.pair, example.dateTime))
		changed, err := event.NewEndpoint[datepicker.RangeChange]("/events/datepicker/normal/range-"+example.name, func(_ context.Context, data datepicker.RangeChange) (event.Result, error) {
			if data.Value != nil {
				for _, value := range *data.Value {
					if value.Kind() != date.KindLocalDateTime {
						return event.Result{}, fmt.Errorf("range demo: expected local-datetime endpoints")
					}
				}
			}
			return event.Result{Commands: []event.Command{event.Send(state.Set(responseModel, clockText(data.Value, example.dateTime)))}}, nil
		})
		if err != nil {
			return nil, err
		}
		mux.Handle(changed.Path(), app.EventHandler(changed))
		var picker templ.Component
		if example.dateTime {
			p := makeProps(example.name)
			p.Bind, p.OnChange, p.Now, p.ValueKind = state.Bind(model), changed.Binding(), clockNow, date.KindLocalDateTime
			p.Format = "YYYY-MM-DD HH:mm"
			p.ShowTime = datepicker.RangeTimeOptions{Format: "HH:mm", ShowSecond: option.Some(false), MinuteStep: option.Some(15), DefaultOpenValue: datepicker.RangeValue{clockNow, clockNow}}
			picker = datepicker.Range(p)
		} else {
			id := "datepicker-normal-range-" + example.name
			picker = timepicker.Range(timepicker.RangeProps{Ref: timepicker.NewRangeRef(id).WithInputIDs("shift-from", ""), Key: key.String(id), Bind: state.Bind(model), OnChange: changed.Binding(), Now: clockNow, ValueKind: date.KindLocalDateTime, Format: "HH:mm", ShowSecond: option.Some(false), MinuteStep: option.Some(15), DefaultOpenValue: timepicker.RangeValue{clockNow, clockNow}, Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}, Styles: semantic.Styles{"popup.container": {"max-width": "calc(100vw - 80px)", "overflow-x": "auto"}}})
		}
		basicContent = datepickerNormalColumn(basicContent, datepickerNormalLabel(example.label, picker), datepickerNormalFrame(input.New(input.Props{ID: "datepicker-normal-range-" + example.name + "-result", Bind: state.Bind(responseModel), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": example.label + "提交结果"}, Style: semantic.Style{"width": "100%"}})))
	}

	partial := makeProps("partial")
	partial.DefaultValue, partial.AllowEmpty, partial.Disabled = option.Some(datepickerRangePair(days[12], date.Null())), [2]bool{false, true}, [2]bool{true, false}
	limited := makeProps("limited")
	limited.MinDate, limited.MaxDate, limited.DisabledDate = days[5], days[25], datepickerRangeFromLimit()
	constraints := datepickerNormalColumn(datepickerNormalLabel("开始日期锁定，结束日期可空", datepicker.Range(partial)), datepickerNormalLabel("11月5日至25日，另一端距起选日期最多六天", datepicker.Range(limited)))
	constraints = config.Provider(config.Props{ID: "datepicker-normal-range-provider", DatePicker: &config.DatePickerConfig{Config: semantic.Config{Style: semantic.Style{"letter-spacing": "5px"}, ClassNames: semantic.ClassNames{"popup": "range-date-popup"}}, SuffixIcon: providerIcon("calendar"), AllowClear: config.InputClearOptions{ClearIcon: providerIcon("close-circle")}}, RangePicker: &config.RangePickerConfig{Class: "range-provider", Style: semantic.Style{"letter-spacing": "0.35px"}, Variant: config.Underlined, Separator: content.Text("至")}}, constraints)

	formRef := form.NewRef("datepicker-normal-range-form", option.Some(datepickerRangeFormValues{Period: datepickerRangePair(days[12], days[17])}))
	finish, err := event.NewEndpoint[form.Submit[datepickerRangeFormValues]]("/actions/datepicker/normal/range-finish", func(_ context.Context, data form.Submit[datepickerRangeFormValues]) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-normal-range-form-result", element.New("output", element.Props{ID: "datepicker-normal-range-form-output", Attrs: templ.Attributes{"aria-live": "polite"}}, antgo.Text("Go 收到："+datepickerRangeText(data.Values.Period))))}}, nil
	}, event.WithRegions("datepicker-normal-range-form-result"))
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))
	p := makeProps("content")
	p.ExtraFooter = content.View(datepickerRangeFooter("Go 页脚备注"))
	renderer, err := datepicker.NewRangeRenderer("/actions/datepicker/normal/range-render", p, datepicker.RangeRendererConfig{Version: "datepicker-range-normal@1", CellRender: datepickerRangeCell})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	body := func(revision string) templ.Component {
		actual := form.New(form.Props[datepickerRangeFormValues]{Ref: formRef, Layout: "vertical", OnFinish: finish.Binding()}, form.Item(form.ItemProps{Name: form.Path("period"), Label: "预约起止日期", Rules: []form.Rule{{Type: "array", Required: option.Some(true), Len: option.Some(2.0), DefaultField: &form.Rule{Type: "date", Required: option.Some(true)}, Message: "请选择完整日期范围"}}}, renderer.Range()), button.New(button.Props{ID: "datepicker-normal-range-submit", Type: button.Primary, HTMLType: button.Submit}, antgo.Text("提交范围")))
		return datepickerNormalColumn(element.New("span", element.Props{ID: "datepicker-normal-range-revision"}, antgo.Text("内容版本："+revision)), actual)
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/datepicker/normal/range-refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-normal-range-region", body("1"))}}, nil
	}, event.WithRegions("datepicker-normal-range-region"))
	if err != nil {
		return nil, err
	}
	remove, err := event.NewEndpoint[button.Click]("/actions/datepicker/normal/range-remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-normal-range-region", element.New("span", element.Props{ID: "datepicker-normal-range-removed"}, antgo.Text("范围表单已移除")))}}, nil
	}, event.WithRegions("datepicker-normal-range-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	mux.Handle(remove.Path(), app.EventHandler(remove))
	contentDemo := datepickerNormalFrame(datepickerNormalColumn(element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "datepicker-normal-range-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份内容")), button.New(button.Props{ID: "datepicker-normal-range-remove", OnClick: remove.Binding()}, antgo.Text("移除表单"))), antgo.Region("datepicker-normal-range-region", body("0")), antgo.Region("datepicker-normal-range-form-result", element.New("output", element.Props{ID: "datepicker-normal-range-form-output"}, antgo.Text("尚未提交")))))
	return []Scenario{
		{ID: "datepicker-range-basic", Title: "日期范围、时间与双面板", Description: "两个真实输入共享范围模型；纯日期默认完成两端后提交。时间范围默认逐端确认：改完一端确定后，切到另一端再确定提交。示例保留 local-datetime 日期锚点，窄屏可横向滚动面板。", Content: basicContent},
		{ID: "datepicker-range-constraints", Title: "可空端点、单侧禁用与范围限制", Description: "AllowEmpty 分别控制两端是否可空；锁定开始日期时清除仅移除可编辑的结束日期。另一示例按 info.from 限制间距。局部 RangePicker 配置提供下划线、分隔符和字距；语义及日历、清除图标继续取自 DatePicker。", Content: constraints},
		{ID: "datepicker-range-content", Title: "双面板 Go 内容、Form 与 Region", Description: "30日出现在相邻面板时，各有独立 Go Input 身份；页脚也由 Go 渲染。Form 将完整范围解码为 *RangeValue，同身份 Region 更新保留草稿，移除时释放浮层。", Content: contentDemo},
	}, nil
}
