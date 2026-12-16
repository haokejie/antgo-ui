package demos

import (
	"context"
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

type datepickerMultipleFormValues struct {
	Dates []date.Value `json:"dates"`
}

func datepickerMultipleText(values []date.Value) string {
	if values == nil {
		return "null（已清空）"
	}
	labels := make([]string, len(values))
	for i, value := range values {
		labels[i] = datepickerNormalText(value)
	}
	return "[" + strings.Join(labels, ", ") + "]"
}

func datepickerMultipleScenarios(mux *http.ServeMux, app *antgo.App, now date.Value) ([]Scenario, error) {
	dates := make(map[int]date.Value)
	for _, n := range []int{5, 12, 18, 21} {
		value, err := date.Date(2026, 11, n)
		if err != nil {
			return nil, err
		}
		dates[n] = value
	}
	day := func(n int) date.Value { return dates[n] }
	makeProps := func(name string) datepicker.MultipleProps {
		id := "datepicker-normal-multiple-" + name
		return datepicker.MultipleProps{Ref: datepicker.NewMultipleRef(id), Key: key.String(id), Now: now, ValueKind: date.KindDateOnly, Placeholder: "选择多个日期", Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}
	}
	selected := state.New("datepicker-normal-multiple-value", []date.Value{})
	result := state.New("datepicker-normal-multiple-result", "[]")
	changed, err := event.NewEndpoint[datepicker.MultipleChange]("/events/datepicker/normal/multiple-change", func(_ context.Context, data datepicker.MultipleChange) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(result, datepickerMultipleText(data.Value)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), app.EventHandler(changed))
	basic := makeProps("basic")
	basic.Bind, basic.OnChange = state.Bind(selected), changed.Binding()
	confirmed := makeProps("confirmed")
	confirmed.DefaultValue, confirmed.Order, confirmed.NeedConfirm = option.Some([]date.Value{day(18), day(12)}), option.Some(false), option.Some(true)
	basicContent := datepickerNormalColumn(datepickerNormalLabel("默认排序，点击外部提交", datepicker.Multiple(basic)), datepickerNormalFrame(input.New(input.Props{ID: "datepicker-normal-multiple-result", Bind: state.Bind(result), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "已提交日期列表"}, Style: semantic.Style{"width": "100%"}})), datepickerNormalLabel("保留选择顺序，点击确定提交", datepicker.Multiple(confirmed)))

	seed := []date.Value{day(5), day(12), day(18), day(21)}
	var overflow []templ.Component
	for _, item := range []struct {
		name, label string
		count       any
		size        config.Size
		disabled    bool
	}{{"fixed", "最多显示两个标签", 2, "middle", false}, {"responsive", "随可用宽度折叠", "responsive", "small", false}, {"disabled", "禁用状态保留完整选值", 2, "large", true}} {
		p := makeProps(item.name)
		p.DefaultValue, p.MaxTagCount, p.Size, p.Disabled = option.Some(seed), item.count, item.size, option.Some(item.disabled)
		overflow = append(overflow, datepickerNormalLabel(item.label, datepicker.Multiple(p)))
	}

	formRef := form.NewRef("datepicker-normal-multiple-form", option.Some(datepickerMultipleFormValues{Dates: []date.Value{day(12), day(18)}}))
	finish, err := event.NewEndpoint[form.Submit[datepickerMultipleFormValues]]("/actions/datepicker/normal/multiple-finish", func(_ context.Context, data form.Submit[datepickerMultipleFormValues]) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-normal-multiple-form-result", element.New("output", element.Props{ID: "datepicker-normal-multiple-form-output", Attrs: templ.Attributes{"aria-live": "polite"}}, antgo.Text("Go 收到："+datepickerMultipleText(data.Values.Dates))))}}, nil
	}, event.WithRegions("datepicker-normal-multiple-form-result"))
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))
	p := makeProps("content")
	p.ExtraFooter = content.View(datepickerNormalFooter())
	renderer, err := datepicker.NewMultipleRenderer("/actions/datepicker/normal/multiple-render", p, datepicker.MultipleRendererConfig{Version: "datepicker-multiple-normal@1", TagRender: func(_ context.Context, info datepicker.TagInfo) (content.Node, error) {
		return content.View(element.New("span", element.Props{Attrs: templ.Attributes{"data-dpm-tag": info.Label}, Style: semantic.Style{"display": "inline-flex", "align-items": "center", "gap": "2px"}}, info.Origin(), element.New("small", element.Props{}, antgo.Text("Go")))), nil
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	body := func(revision string) templ.Component {
		actual := form.New(form.Props[datepickerMultipleFormValues]{Ref: formRef, Layout: "vertical", OnFinish: finish.Binding()}, form.Item(form.ItemProps{Name: form.Path("dates"), Label: "预约日期列表", Rules: []form.Rule{{Type: "array", Required: option.Some(true), Min: option.Some(1.0), DefaultField: &form.Rule{Type: "date"}, Message: "至少选择一个日期"}}}, renderer.Multiple()), button.New(button.Props{ID: "datepicker-normal-multiple-submit", HTMLType: button.Submit, Type: button.Primary}, antgo.Text("提交日期列表")))
		return datepickerNormalColumn(element.New("span", element.Props{ID: "datepicker-normal-multiple-revision"}, antgo.Text("内容版本："+revision)), actual)
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/datepicker/normal/multiple-refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-normal-multiple-region", body("1"))}}, nil
	}, event.WithRegions("datepicker-normal-multiple-region"))
	if err != nil {
		return nil, err
	}
	remove, err := event.NewEndpoint[button.Click]("/actions/datepicker/normal/multiple-remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("datepicker-normal-multiple-region", element.New("span", element.Props{ID: "datepicker-normal-multiple-removed"}, antgo.Text("多选表单已移除")))}}, nil
	}, event.WithRegions("datepicker-normal-multiple-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	mux.Handle(remove.Path(), app.EventHandler(remove))
	contentDemo := datepickerNormalFrame(datepickerNormalColumn(element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "datepicker-normal-multiple-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份内容")), button.New(button.Props{ID: "datepicker-normal-multiple-remove", OnClick: remove.Binding()}, antgo.Text("移除表单"))), antgo.Region("datepicker-normal-multiple-region", body("0")), antgo.Region("datepicker-normal-multiple-form-result", element.New("output", element.Props{ID: "datepicker-normal-multiple-form-output"}, antgo.Text("尚未提交")))))
	return []Scenario{
		{ID: "datepicker-multiple-basic", Title: "多选、顺序与确认", Description: "多选共用日期面板，默认按日期排序、点击外部提交；Order=false 保留选择顺序，NeedConfirm=true 需要点击确定。清空返回 null，逐项移除到最后返回空数组。多选不支持 showTime。", Content: basicContent},
		{ID: "datepicker-multiple-overflow", Title: "标签折叠与尺寸", Description: "MaxTagCount 仅折叠显示，完整日期列表仍保留。支持固定数量与 responsive，自适应示例可随窗口宽度变化。默认标签有独立关闭入口，禁用后不提供关闭。", Content: datepickerNormalColumn(overflow...)},
		{ID: "datepicker-multiple-content", Title: "Go 标签、日期数组与 Region", Description: "显式 MultipleRenderer 为标签准备 Go 内容；页脚为真实 Go Input。Form 校验日期数组并解码为 []date.Value，同身份 Region 更新保留草稿，移除会清理浮层。", Content: contentDemo},
	}, nil
}
