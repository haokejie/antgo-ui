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

	"github.com/a-h/templ"
)

const DatePickerModesExample = `selected := state.New("report-quarter", date.Null())
datepicker.New(datepicker.Props{
    Ref: datepicker.NewRef("report-quarter-picker"),
    Picker: datepicker.Quarter,
    Bind: state.Bind(selected),
    ValueKind: date.KindDateOnly,
})
// Picker 可选 Date、Month、Quarter、Year、Week；省略时为 Date。
// Mode 只控制临时展示面板；Picker 决定何时完成选择。
// 默认格式来自原组件：YYYY-MM、YYYY-[Q]Q、YYYY、gggg-wo。
// Week 的周编号与跨年归属跟随当前 locale。
// 模型仍为完整 date.Value；显示格式不会把日期值变成普通字符串。`

type datepickerModesFormValues struct {
	Period date.Value `json:"period"`
}

func DatePickerModesScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	now, err := date.Date(2026, 11, 12)
	if err != nil {
		return nil, err
	}
	result := func(id string, model state.Ref[string]) templ.Component {
		return input.New(input.Props{ID: id, ReadOnly: true, Bind: state.Bind(model), Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "已提交周期"}, Style: semantic.Style{"width": "100%"}})
	}
	changed := func(name string, target state.Ref[string]) (event.Binding[datepicker.Change], error) {
		endpoint, err := event.NewEndpoint[datepicker.Change]("/events/datepicker/modes/"+name+"/change", func(_ context.Context, change datepicker.Change) (event.Result, error) {
			text := "已清空"
			if !change.Value.IsNull() && !change.Value.IsUndefined() {
				if err := change.DateString.Decode(&text); err != nil {
					return event.Result{}, err
				}
				text += " · 日期值：" + datepickerNormalText(change.Value)
			}
			return event.Result{Commands: []event.Command{event.Send(state.Set(target, text))}}, nil
		})
		if err != nil {
			return event.Binding[datepicker.Change]{}, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		return endpoint.Binding(), nil
	}
	props := func(name string, picker datepicker.PanelMode) datepicker.Props {
		id := "datepicker-modes-" + name
		return datepicker.Props{ID: id, Key: key.String(id), Picker: picker, Now: now, ValueKind: date.KindDateOnly, Style: semantic.Style{"width": "100%", "min-width": "0", "max-width": "100%"}}
	}
	var basics []templ.Component
	for _, item := range []struct {
		name, label string
		picker      datepicker.PanelMode
	}{
		{"month", "选择月份", datepicker.Month},
		{"quarter", "选择季度", datepicker.Quarter},
		{"year", "选择年份", datepicker.Year},
		{"week", "选择整周", datepicker.Week},
	} {
		selected := state.New("datepicker-modes-"+item.name+"-value", date.Null())
		text := state.New("datepicker-modes-"+item.name+"-text", "尚未选择")
		binding, err := changed(item.name, text)
		if err != nil {
			return nil, err
		}
		p := props(item.name, item.picker)
		p.Bind, p.OnChange = state.Bind(selected), binding
		basics = append(basics, datepickerNormalLabel(item.label, datepickerNormalColumn(datepicker.New(p), result("datepicker-modes-"+item.name+"-result", text))))
	}

	selected := state.New("datepicker-modes-control-value", date.Null())
	cursor := state.New("datepicker-modes-control-cursor", now)
	mode := state.New("datepicker-modes-control-mode", datepicker.Year)
	controlText := state.New("datepicker-modes-control-text", "选年只改变面板，选季度才提交")
	controlChanged, err := changed("control", controlText)
	if err != nil {
		return nil, err
	}
	control := props("controlled", datepicker.Quarter)
	control.Bind, control.BindPickerValue, control.BindMode = state.Bind(selected), state.Bind(cursor), state.Bind(mode)
	control.OnChange = controlChanged
	control.ExtraFooter = content.View(datepickerNormalFooter())
	external, err := date.Date(2027, 4, 1)
	if err != nil {
		return nil, err
	}
	controls := element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}},
		button.New(button.Props{ID: "datepicker-modes-control-set", OnClick: event.Do[button.Click](state.Set(selected, external))}, antgo.Text("模型改为 2027 年第二季度")),
		button.New(button.Props{ID: "datepicker-modes-control-clear", OnClick: event.Do[button.Click](state.Set(selected, date.Null()))}, antgo.Text("清空模型")),
	)
	controlContent := datepickerNormalColumn(datepickerNormalFrame(datepickerNormalColumn(datepicker.New(control), result("datepicker-modes-control-result", controlText))), controls)

	ref := form.NewRef("datepicker-modes-form-fields", option.Some(datepickerModesFormValues{Period: date.Null()}))
	finish, err := event.NewEndpoint[form.Submit[datepickerModesFormValues]]("/actions/datepicker/modes/form-finish", func(_ context.Context, submit form.Submit[datepickerModesFormValues]) (event.Result, error) {
		civil, ok := submit.Values.Period.Civil()
		if !ok {
			return event.Result{}, fmt.Errorf("period must be a valid civil date")
		}
		text := fmt.Sprintf("Go 收到日期值：%04d-%02d-%02d · %s", civil.Year, civil.Month, civil.Day, submit.Values.Period.Kind())
		return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-modes-form-result", element.New("output", element.Props{ID: "datepicker-modes-form-output", Attrs: templ.Attributes{"aria-live": "polite"}}, antgo.Text(text)))}}, nil
	}, event.WithRegions("datepicker-modes-form-result"))
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))
	field := props("form-week", datepicker.Week)
	body := func(revision string) templ.Component {
		return datepickerNormalColumn(element.New("span", element.Props{ID: "datepicker-modes-form-revision"}, antgo.Text("内容版本："+revision)),
			form.New(form.Props[datepickerModesFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding()},
				form.Item(form.ItemProps{Name: form.Path("period"), Label: "报表周", Rules: []form.Rule{{Type: "date", Required: option.Some(true), Message: "请选择报表周"}}}, datepicker.New(field)),
				element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}},
					button.New(button.Props{ID: "datepicker-modes-form-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("提交到 Go")),
					button.New(button.Props{ID: "datepicker-modes-form-reset", HTMLType: button.Reset}, antgo.Text("重置")),
				),
			),
		)
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/datepicker/modes/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-modes-form-region", body("1"))}}, nil
	}, event.WithRegions("datepicker-modes-form-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	formContent := datepickerNormalFrame(datepickerNormalColumn(
		button.New(button.Props{ID: "datepicker-modes-form-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份表单")),
		antgo.Region("datepicker-modes-form-region", body("0")),
		antgo.Region("datepicker-modes-form-result", element.New("output", element.Props{ID: "datepicker-modes-form-output"}, antgo.Text("尚未提交"))),
	))
	return []Scenario{
		{ID: "datepicker-modes-basic", Title: "月、季度、年与周", Description: "Picker 决定选择粒度，使用对应的默认格式；模型仍保存完整日期值。周编号与跨年归属遵循当前语言，示例用固定日期作为面板锚点。", Content: datepickerNormalColumn(basics...)},
		{ID: "datepicker-modes-control", Title: "季度选择与独立面板状态", Description: "先选年份，再选季度；切换面板不会提前提交。最终值、面板游标和面板模式分别绑定，按钮可从外部更新或清空值；Go 页脚备注在面板切换时保留。", Content: controlContent},
		{ID: "datepicker-modes-form", Title: "整周、Form 与 Region", Description: "整周选择通过日期 codec 进入表单，提交到 Go 时仍是 date.Value。刷新同身份表单保留已选值；重置恢复为空。", Content: formContent},
	}, nil
}
