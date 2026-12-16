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
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strings"

	"github.com/a-h/templ"
)

const DatePickerPeriodExample = `period := state.New("report-range", (*datepicker.RangeValue)(nil))
datepicker.Range(datepicker.RangeProps{
    Ref: datepicker.NewRangeRef("report-months"),
    Picker: datepicker.Month,
    Bind: state.Bind(period),
})
quarters := state.New("report-quarters", []date.Value{})
datepicker.Multiple(datepicker.MultipleProps{
    Ref: datepicker.NewMultipleRef("report-quarter-list"),
    Picker: datepicker.Quarter,
    Bind: state.Bind(quarters),
})
// 两种入口的 Picker 均支持 Date、Month、Quarter、Year、Week。
// Range 仍是一对日期，Multiple 仍是日期数组；格式不会截断模型中的日期。
// 默认多选在点击外部时提交；NeedConfirm: option.Some(true) 改为确定后提交。
// Form 字段对应 *datepicker.RangeValue 和 []date.Value。`

type datepickerPeriodFormValues struct {
	Range    *datepicker.RangeValue `json:"range"`
	Multiple []date.Value           `json:"multiple"`
}

func DatePickerPeriodScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	now, err := date.Date(2026, 11, 12)
	if err != nil {
		return nil, err
	}
	result := func(id string, model state.Ref[string]) templ.Component {
		return input.New(input.Props{ID: id, Bind: state.Bind(model), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "周期提交结果"}, Style: semantic.Style{"width": "100%"}})
	}
	const seed = "尚未提交"
	style := semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}
	rangeProps := func(name string, picker datepicker.PanelMode) datepicker.RangeProps {
		id := "datepicker-period-" + name
		return datepicker.RangeProps{Ref: datepicker.NewRangeRef(id), Key: key.String(id), Picker: picker, Now: now, ValueKind: date.KindDateOnly, Style: style,
			Styles: semantic.Styles{"popup.container": {"max-width": "calc(100vw - 48px)", "overflow-x": "auto"}}}
	}
	multipleProps := func(name string, picker datepicker.PanelMode) datepicker.MultipleProps {
		id := "datepicker-period-" + name
		return datepicker.MultipleProps{Ref: datepicker.NewMultipleRef(id), Key: key.String(id), Picker: picker, Now: now, ValueKind: date.KindDateOnly, Style: style}
	}
	var ranges, multiples []templ.Component
	for _, item := range []struct {
		name, label string
		picker      datepicker.PanelMode
	}{{"month", "月份", datepicker.Month}, {"quarter", "季度", datepicker.Quarter}, {"year", "年份", datepicker.Year}, {"week", "整周", datepicker.Week}} {
		rangeValue := state.New("datepicker-period-range-"+item.name+"-value", (*datepicker.RangeValue)(nil))
		rangeText := state.New("datepicker-period-range-"+item.name+"-text", seed)
		endpoint, err := event.NewEndpoint[datepicker.RangeChange]("/events/datepicker/period/range-"+item.name, func(_ context.Context, change datepicker.RangeChange) (event.Result, error) {
			text := "已清空（null）"
			if change.Value != nil {
				var labels []string
				if err := change.DateString.Decode(&labels); err != nil {
					return event.Result{}, err
				}
				text = strings.Join(labels, " → ") + " · " + datepickerRangeText(change.Value)
			}
			return event.Result{Commands: []event.Command{event.Send(state.Set(rangeText, text))}}, nil
		})
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		rp := rangeProps("range-"+item.name, item.picker)
		rp.Bind, rp.OnChange = state.Bind(rangeValue), endpoint.Binding()
		ranges = append(ranges, datepickerNormalLabel(item.label+"范围", datepickerNormalColumn(datepicker.Range(rp), result("datepicker-period-range-"+item.name+"-result", rangeText))))

		multipleValue := state.New("datepicker-period-multiple-"+item.name+"-value", []date.Value{})
		multipleText := state.New("datepicker-period-multiple-"+item.name+"-text", seed)
		multipleEndpoint, err := event.NewEndpoint[datepicker.MultipleChange]("/events/datepicker/period/multiple-"+item.name, func(_ context.Context, change datepicker.MultipleChange) (event.Result, error) {
			text := "已清空（null）"
			if change.Value != nil {
				var labels []string
				if err := change.DateString.Decode(&labels); err != nil {
					return event.Result{}, err
				}
				text = "[" + strings.Join(labels, ", ") + "] · " + datepickerMultipleText(change.Value)
			}
			return event.Result{Commands: []event.Command{event.Send(state.Set(multipleText, text))}}, nil
		})
		if err != nil {
			return nil, err
		}
		mux.Handle(multipleEndpoint.Path(), app.EventHandler(multipleEndpoint))
		mp := multipleProps("multiple-"+item.name, item.picker)
		mp.Bind, mp.OnChange = state.Bind(multipleValue), multipleEndpoint.Binding()
		multiples = append(multiples, datepickerNormalLabel("多选"+item.label, datepickerNormalColumn(datepicker.Multiple(mp), result("datepicker-period-multiple-"+item.name+"-result", multipleText))))
	}

	ref := form.NewRef("datepicker-period-form-fields", option.Some(datepickerPeriodFormValues{Range: nil, Multiple: []date.Value{}}))
	finish, err := event.NewEndpoint[form.Submit[datepickerPeriodFormValues]]("/actions/datepicker/period/form-finish", func(_ context.Context, submit form.Submit[datepickerPeriodFormValues]) (event.Result, error) {
		if submit.Values.Range == nil || len(submit.Values.Multiple) == 0 {
			return event.Result{}, fmt.Errorf("period demo: expected a range and selected quarters")
		}
		for _, value := range append((*submit.Values.Range)[:], submit.Values.Multiple...) {
			if value.Kind() != date.KindDateOnly || !value.IsValid() {
				return event.Result{}, fmt.Errorf("period demo: expected valid date-only values")
			}
		}
		text := "Go 收到周范围：" + datepickerRangeText(submit.Values.Range) + "；季度数组：" + datepickerMultipleText(submit.Values.Multiple)
		return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-period-form-result", element.New("output", element.Props{ID: "datepicker-period-form-output", Attrs: templ.Attributes{"aria-live": "polite"}}, antgo.Text(text)))}}, nil
	}, event.WithRegions("datepicker-period-form-result"))
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))
	rp := rangeProps("form-range", datepicker.Week)
	rp.ExtraFooter = content.View(datepickerNormalFooter())
	mp := multipleProps("form-multiple", datepicker.Quarter)
	mp.NeedConfirm = option.Some(true)
	body := func(revision string) templ.Component {
		return datepickerNormalColumn(element.New("span", element.Props{ID: "datepicker-period-form-revision"}, antgo.Text("内容版本："+revision)),
			form.New(form.Props[datepickerPeriodFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding()},
				form.Item(form.ItemProps{Name: form.Path("range"), Label: "报表周范围", Rules: []form.Rule{{Type: "array", Required: option.Some(true), Len: option.Some(2.0), DefaultField: &form.Rule{Type: "date"}}}}, datepicker.Range(rp)),
				form.Item(form.ItemProps{Name: form.Path("multiple"), Label: "报表季度（确定后提交）", Rules: []form.Rule{{Type: "array", Required: option.Some(true), Min: option.Some(1.0), DefaultField: &form.Rule{Type: "date"}}}}, datepicker.Multiple(mp)),
				element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "datepicker-period-form-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("提交到 Go")), button.New(button.Props{ID: "datepicker-period-form-reset", HTMLType: button.Reset}, antgo.Text("重置"))),
			),
		)
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/datepicker/period/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-period-form-region", body("1"))}}, nil
	}, event.WithRegions("datepicker-period-form-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	formContent := datepickerNormalFrame(datepickerNormalColumn(button.New(button.Props{ID: "datepicker-period-form-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份表单")), antgo.Region("datepicker-period-form-region", body("0")), antgo.Region("datepicker-period-form-result", element.New("output", element.Props{ID: "datepicker-period-form-output"}, antgo.Text(seed)))))
	return []Scenario{
		{ID: "datepicker-period-range", Title: "月份、季度、年份与整周范围", Description: "Picker 决定两端的选择粒度与默认格式。原双面板展示相邻周期；窄屏在浮层内部横向查看另一个面板。两端仍共用一个日期对，默认自动排序，清空回到 null。", Content: datepickerNormalColumn(ranges...)},
		{ID: "datepicker-period-multiple", Title: "周期多选与标签", Description: "月、季、年、周均可多选，按当前周期判断选中和增删，默认排序。点击外部提交，标签可逐项关闭；完整日期值仍保留在数组中，清空为 null，移除最后一项为 []。清空图标沿原组件在悬浮或内部聚焦时显示，触摸可逐项关闭标签或使用表单重置。", Content: datepickerNormalColumn(multiples...)},
		{ID: "datepicker-period-form", Title: "周期范围、多选与表单刷新", Description: "周范围与季度数组使用原日期 codec 进入同一表单；季度多选点击确定后提交。刷新同身份表单保留值，Go 接收原子日期对和日期数组，重置恢复初值。范围页脚是真实 Go Input。", Content: formContent},
	}, nil
}
