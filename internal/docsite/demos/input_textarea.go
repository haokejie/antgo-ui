package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"unicode/utf16"

	"github.com/a-h/templ"
)

type TextArea73Values struct {
	Notes string `json:"notes"`
}
type InputTextAreaBindings struct {
	changed event.Binding[input.Change]
	resized event.Binding[input.Resize]
	refresh event.Binding[button.Click]
}

func InputTextAreaEndpoints(mux *http.ServeMux, app *antgo.App) (InputTextAreaBindings, error) {
	var b InputTextAreaBindings
	changed, err := event.NewEndpoint[input.Change]("/actions/textarea73-change", func(_ context.Context, value input.Change) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("textarea73-result", "尚未输入"), fmt.Sprintf("收到 %d 个 UTF-16 单元", len(utf16.Encode([]rune(value.Value))))))}}, nil
	})
	if err != nil {
		return b, err
	}
	mux.Handle(changed.Path(), app.EventHandler(changed))
	b.changed = changed.Binding()
	resized, err := event.NewEndpoint[input.Resize]("/actions/textarea73-resize", func(_ context.Context, size input.Resize) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(state.New("textarea73-size", "等待尺寸通知"), fmt.Sprintf("%.0f × %.0f", size.Width, size.Height)))}}, nil
	})
	if err != nil {
		return b, err
	}
	mux.Handle(resized.Path(), app.EventHandler(resized))
	b.resized = resized.Binding()
	refresh, err := event.NewEndpoint[button.Click]("/actions/textarea73-refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("textarea73-region-demo", InputTextAreaTarget(true))}}, nil
	}, event.WithRegions("textarea73-region-demo"))
	if err != nil {
		return b, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	b.refresh = refresh.Binding()
	return b, nil
}

func InputTextAreas(b InputTextAreaBindings) Scenario {
	disabled := state.New("textarea73-disabled", false)
	shared := state.New("textarea73-model", "多行文本\n支持中文、emoji 😀")
	ref := input.NewRef("textarea73-basic")
	formRef := form.NewRef[TextArea73Values]("textarea73-form", option.Some(TextArea73Values{Notes: "表单初值\n重置恢复此内容"}))
	spaceForCount := semantic.Style{"margin-bottom": "22px", "width": "100%"}
	return Scenario{ID: "input-textarea-demo", Title: "TextArea 多行文本与自动高度", Description: "自动高度按实际换行测量，可设置行数范围；计数、清除、表单值、Ref 与 HTTP 更新沿同一输入生命周期。", Wide: true,
		Content: flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16, Style: semantic.Style{"width": "100%", "max-width": "640px"}},
			checkbox.New(checkbox.Props{ID: "textarea73-disabled", Bind: state.Bind(disabled)}, antgo.Text("禁用多行输入")),
			antgo.Text("自动高度：2–5 行，绑定模型并显示计数"),
			input.TextArea(input.TextAreaProps{Ref: ref, Bind: state.Bind(shared), AutoSize: input.AutoSizeOptions{MinRows: option.Some(2.0), MaxRows: option.Some(5.0)}, AllowClear: true, ShowCount: true, DisabledWhen: state.Truth(disabled), Style: spaceForCount, OnChange: b.changed, OnResize: b.resized, Attrs: templ.Attributes{"aria-label": "自动高度多行文本"}}),
			button.New(button.Props{ID: "textarea73-focus", OnClick: event.Do[button.Click](ref.Focus(input.FocusOptions{Cursor: input.CursorAll}))}, antgo.Text("聚焦并全选多行文本")),
			antgo.Text("原生 rows 与垂直拖拽，最多 80 个 UTF-16 单元"),
			input.TextArea(input.TextAreaProps{ID: "textarea73-rows", Rows: option.Some(3), MaxLength: option.Some(80), ShowCount: true, AllowClear: true, DefaultValue: option.Some("可以拖动右下角调整高度。"), DisabledWhen: state.Truth(disabled), Style: spaceForCount, Attrs: templ.Attributes{"aria-label": "可调整高度的多行文本"}}),
			antgo.Text("Form 字段与本地重置"),
			form.New(form.Props[TextArea73Values]{Ref: formRef, Layout: "vertical"},
				form.Item(form.ItemProps{Name: form.Path("notes"), Label: "备注"}, input.TextArea(input.TextAreaProps{ID: "textarea73-notes", AutoSize: input.AutoSizeOptions{MinRows: option.Some(2.0), MaxRows: option.Some(4.0)}, AllowClear: true, DisabledWhen: state.Truth(disabled)})),
				button.New(button.Props{ID: "textarea73-reset", OnClick: event.Do[button.Click](formRef.Reset())}, antgo.Text("重置备注")),
			),
			antgo.Region("textarea73-region-demo", InputTextAreaTarget(false)),
			button.New(button.Props{ID: "textarea73-refresh", OnClick: b.refresh}, antgo.Text("HTTP 更新外观与行数配置")),
			input.New(input.Props{ID: "textarea73-result", ReadOnly: true, Bind: state.Bind(state.New("textarea73-result", "尚未输入")), Attrs: templ.Attributes{"aria-label": "多行输入通知"}}),
			input.New(input.Props{ID: "textarea73-size", ReadOnly: true, Bind: state.Bind(state.New("textarea73-size", "等待尺寸通知")), Attrs: templ.Attributes{"aria-label": "多行尺寸通知"}}),
		),
	}
}

func InputTextAreaTarget(updated bool) templ.Component {
	p := input.TextAreaProps{ID: "textarea73-target", DefaultValue: option.Some("这里的草稿在 HTTP 配置更新后保留。"), AutoSize: input.AutoSizeOptions{MinRows: option.Some(2.0), MaxRows: option.Some(4.0)}, Attrs: templ.Attributes{"aria-label": "HTTP 保留多行草稿"}}
	if updated {
		p.AutoSize = false
		p.Rows = option.Some(4)
		p.Variant = "filled"
	}
	return input.TextArea(p)
}
