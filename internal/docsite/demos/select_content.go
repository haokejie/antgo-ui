package demos

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"html"
	"io"
	"net/http"
)

type selectCallbacks[T any] struct {
	change                event.Binding[selectbox.Change[T]]
	selectValue, deselect event.Binding[selectbox.Selection]
	clear                 event.Binding[selectbox.Clear]
}

func selectCallback[E any](mux *http.ServeMux, app *antgo.App, path, label string) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E](path, func(context.Context, E) (event.Result, error) {
		return event.Result{Commands: []event.Command{message.Success(label)}}, nil
	})
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
func newSelectCallbacks[T any](mux *http.ServeMux, app *antgo.App, kind string) (selectCallbacks[T], error) {
	var c selectCallbacks[T]
	base := "/events/select84/" + kind + "/"
	var err error
	if c.change, err = selectCallback[selectbox.Change[T]](mux, app, base+"change", "值已更新"); err != nil {
		return c, err
	}
	if c.selectValue, err = selectCallback[selectbox.Selection](mux, app, base+"select", "已选择选项"); err != nil {
		return c, err
	}
	if c.deselect, err = selectCallback[selectbox.Selection](mux, app, base+"deselect", "已移除选项"); err != nil {
		return c, err
	}
	if c.clear, err = selectCallback[selectbox.Clear](mux, app, base+"clear", "已清空选择"); err != nil {
		return c, err
	}
	return c, nil
}

type select84Labeled struct {
	Value string `json:"value"`
	Label string `json:"label"`
}

// SelectContentScenarios installs real typed handlers. The examples use ordinary
// public Go APIs; no browser test hooks or per-render callback registry is used.
func SelectContentScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	single, err := newSelectCallbacks[*string](mux, app, "single")
	if err != nil {
		return nil, err
	}
	multi, err := newSelectCallbacks[[]string](mux, app, "multiple")
	if err != nil {
		return nil, err
	}
	tags, err := newSelectCallbacks[[]string](mux, app, "tags")
	if err != nil {
		return nil, err
	}
	labelled, err := newSelectCallbacks[*select84Labeled](mux, app, "labelled")
	if err != nil {
		return nil, err
	}
	choices := []selectbox.Option{{Value: "a", Label: content.Text("Alpha")}, {Value: "b", Label: content.Text("Beta")}, {Value: "d", Label: content.Text("Disabled"), Disabled: true}}
	style := semantic.Style{"width": "320px", "max-width": "100%"}
	custom := []selectbox.Option{{Label: content.View(templ.Raw("<strong>Go 选项</strong>")), Options: []selectbox.Option{{Value: "a", Label: select84Label("a", "Alpha")}, {Value: "b", Label: select84Label("b", "Beta")}}}}
	a := "a"
	cities := state.New("select84-content-cities", []string{"a"})
	return []Scenario{
		{ID: "select-content", Title: "Go 自定义选项", Description: "显式预备少量已知 Go 内容，并关闭虚拟滚动。选项和选中标签各有自己的复选框状态；搜索和重绘保留存活的子组件。", Content: selectbox.New(selectbox.Props[*string]{ID: "select84-content", Options: custom, PrepareContent: true, Virtual: option.Some(false), DefaultValue: option.Some(&a), ShowSearch: option.Some(true), AllowClear: true, OnChange: single.change, OnSelect: single.selectValue, OnDeselect: single.deselect, OnClear: single.clear, Style: style})},
		{ID: "select-content-multiple", Title: "多选中的 Go 内容", Description: "选项标签支持普通 Go/templ 组件；另一个控件共享同一模型，选择结果同步更新。", Content: antgo.Group(selectbox.New(selectbox.Props[[]string]{ID: "select84-content-multiple", Mode: selectbox.Multiple, Options: custom, PrepareContent: true, Virtual: option.Some(false), Bind: state.Bind(cities), AllowClear: true, OnChange: multi.change, OnSelect: multi.selectValue, OnDeselect: multi.deselect, OnClear: multi.clear, Style: style}), selectbox.New(selectbox.Props[[]string]{ID: "select84-content-model", Mode: selectbox.Multiple, Options: choices, Bind: state.Bind(cities), Style: style}))},
		{ID: "select-content-nested", Title: "嵌套组件的内容归属", Description: "Go 内容可组合其它组件；父子选择器各自管理输入、选项和浮层。", Content: selectbox.New(selectbox.Props[*string]{ID: "select84-content-nested", PrepareContent: true, Virtual: option.Some(false), DefaultValue: option.Some(&a), Style: style, Options: []selectbox.Option{{Value: "a", Label: content.View(selectbox.New(selectbox.Props[*string]{Options: choices, Placeholder: "内部选择器", Style: semantic.Style{"width": "160px"}}))}, {Value: "b", Label: content.Text("普通选项")}}})},
		{ID: "select-events-single", Title: "选择事件", Description: "选择、值变化和清空通过类型化 Go 端点处理。再次选择当前项仍触发选择事件。", Content: selectbox.New(selectbox.Props[*string]{ID: "select84-events-single", Options: choices, AllowClear: true, ShowSearch: option.Some(true), OnChange: single.change, OnSelect: single.selectValue, OnDeselect: single.deselect, OnClear: single.clear, Style: style})},
		{ID: "select-events-multiple", Title: "多选事件", Description: "点击已选项或移除标签会触发取消选择；清空整体选择不逐项触发取消选择。", Content: selectbox.New(selectbox.Props[[]string]{ID: "select84-events-multiple", Mode: selectbox.Multiple, Options: choices, DefaultValue: option.Some([]string{"a"}), TokenSeparators: []string{","}, AllowClear: true, OnChange: multi.change, OnSelect: multi.selectValue, OnDeselect: multi.deselect, OnClear: multi.clear, Style: style})},
		{ID: "select-events-tags", Title: "标签事件", Description: "新建标签、分隔符和失焦提交沿原生选择事件顺序处理。", Content: selectbox.New(selectbox.Props[[]string]{ID: "select84-events-tags", Mode: selectbox.Tags, Options: choices, DefaultValue: option.Some([]string{"a"}), TokenSeparators: []string{","}, AllowClear: true, OnChange: tags.change, OnSelect: tags.selectValue, OnDeselect: tags.deselect, OnClear: tags.clear, Style: style})},
		{ID: "select-events-labelled", Title: "带标签的值", Description: "LabelInValue 的选择事件保留 value 与 label，选项快照单独传递。", Content: selectbox.New(selectbox.Props[*select84Labeled]{ID: "select84-events-labelled", Options: choices, LabelInValue: true, AllowClear: true, OnChange: labelled.change, OnSelect: labelled.selectValue, OnDeselect: labelled.deselect, OnClear: labelled.clear, Style: style})},
	}, nil
}

func select84Label(key, label string) content.Node {
	return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if _, err := fmt.Fprintf(w, `<span data-select84-label="%s"><strong>%s</strong> `, html.EscapeString(key), html.EscapeString(label)); err != nil {
			return err
		}
		if err := checkbox.New(checkbox.Props{}, antgo.Text("附加选项")).Render(ctx, w); err != nil {
			return err
		}
		_, err := io.WriteString(w, "</span>")
		return err
	}))
}
