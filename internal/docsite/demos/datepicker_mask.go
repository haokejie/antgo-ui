package demos

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"

	"github.com/a-h/templ"
)

const DatePickerMaskExample = `datepicker.New(datepicker.Props{
    Format: datepicker.MaskFormat("YYYY-MM-DD"),
})
datepicker.Range(datepicker.RangeProps{
    Format: datepicker.MaskFormat("YYYY/MM/DD"),
})
// 使用方向键切换或调整日期分段，也可粘贴符合格式的完整日期。`

type datepickerMaskFormValues struct {
	Period *datepicker.RangeValue `json:"period"`
}

func DatePickerMaskScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	start, err := date.Date(2026, 11, 12)
	if err != nil {
		return nil, err
	}
	end, err := date.Date(2026, 11, 16)
	if err != nil {
		return nil, err
	}

	const formID = "datepicker-mask-form"
	const region = formID + "-region"
	const result = formID + "-result"
	output := func(text string) templ.Component {
		return element.New("output", element.Props{ID: formID + "-output", Attrs: templ.Attributes{"aria-live": "polite"}}, antgo.Text(text))
	}
	finish, err := event.NewEndpoint[form.Submit[datepickerMaskFormValues]]("/actions/datepicker/mask/submit", func(_ context.Context, submit form.Submit[datepickerMaskFormValues]) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(result, output("Go 收到日期范围："+datepickerRangeText(submit.Values.Period)))}}, nil
	}, event.WithRegions(result))
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))

	initial := datepicker.RangeValue{start, end}
	ref := form.NewRef(formID+"-fields", option.Some(datepickerMaskFormValues{Period: &initial}))
	body := func(revision string) templ.Component {
		return datepickerNormalColumn(
			element.New("span", element.Props{ID: formID + "-revision"}, antgo.Text("表单版本 "+revision)),
			form.New(form.Props[datepickerMaskFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding()},
				form.Item(form.ItemProps{Name: form.Path("period"), Label: "报表日期范围", Rules: []form.Rule{{Type: "array", Required: option.Some(true), Len: option.Some(2.0)}}},
					datepicker.Range(datepicker.RangeProps{
						Ref: datepicker.NewRangeRef(formID + "-period"), Key: key.String("report-period"),
						Now: start, Format: datepicker.MaskFormat("YYYY/MM/DD"),
						Style:  semantic.Style{"width": "100%", "min-width": "0"},
						Styles: semantic.Styles{"popup.container": {"max-width": "calc(100vw - 48px)", "overflow-x": "auto"}},
					}),
				),
				element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}},
					button.New(button.Props{ID: formID + "-submit", Type: button.Primary, HTMLType: button.Submit}, antgo.Text("提交到 Go")),
					button.New(button.Props{ID: formID + "-reset", HTMLType: button.Reset}, antgo.Text("重置")),
				),
			),
		)
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/datepicker/mask/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(region, body("2"))}}, nil
	}, event.WithRegions(region))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))

	return []Scenario{
		{
			ID: "datepicker-mask-input", Title: "分段日期输入",
			Description: "输入数字编辑年、月、日。按 ← 或 → 切换分段，按 ↑ 或 ↓ 调整数值。也可粘贴完整日期，再按 Enter 确认。",
			Content: datepickerNormalFrame(datepicker.New(datepicker.Props{
				ID: "datepicker-mask-date", Now: start, Format: datepicker.MaskFormat("YYYY-MM-DD"),
				Placeholder: "YYYY-MM-DD", Style: semantic.Style{"width": "100%"},
			})),
		},
		{
			ID: formID, Title: "分段范围输入与表单",
			Description: "用 YYYY/MM/DD 编辑起止日期。提交后查看 Go 收到的日期对。刷新表单保留已提交日期，重置恢复初值。",
			Content: datepickerNormalFrame(datepickerNormalColumn(
				button.New(button.Props{ID: formID + "-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新表单")),
				antgo.Region(region, body("1")),
				antgo.Region(result, output("尚未提交")),
			)),
		},
	}, nil
}
