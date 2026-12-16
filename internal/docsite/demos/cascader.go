package demos

import (
	"context"
	"fmt"
	"net/http"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/cascader"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

const CascaderExample = `path := state.New("project-path", []string{"project", "docs"})
cascader.New[string](cascader.Props[string]{
    ID: "project-picker", Bind: state.Bind(path),
    Options: []cascader.Option{{
        Value: "project", Label: content.Text("项目"),
        Children: []cascader.Option{
            {Value: "docs", Label: content.Text("文档")},
            {Value: "source", Label: content.Text("源码")},
        },
    }},
})
// Multiple 的 Bind 使用 [][]string；Panel 不创建输入框或 Ref。`

func cascaderDemoOptions() []cascader.Option {
	return []cascader.Option{
		{Value: "root", Label: content.Text("项目"), Children: []cascader.Option{
			{Value: "a", Label: content.Text("使用指南")},
			{Value: "b", Label: content.Text("组件 API")},
			{Value: "disabled", Label: content.Text("归档（禁用）"), Disabled: true},
		}},
		{Value: "other", Label: content.Text("示例"), Children: []cascader.Option{{Value: "c", Label: content.Text("完整应用")}}},
	}
}

func cascaderDemoColumn(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
}

func cascaderDemoControls(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px", "max-width": "100%"}}, children...)
}

type cascaderDemoForm struct {
	Path []string `json:"path"`
}

func cascaderGoOption(changed event.Binding[input.Change]) func(context.Context, cascader.OptionRenderInfo) (content.Node, error) {
	return func(ctx context.Context, info cascader.OptionRenderInfo) (content.Node, error) {
		v, exists, err := info.Option.Lookup("value")
		if err != nil {
			return content.Node{}, err
		}
		if !exists {
			return content.Node{}, fmt.Errorf("cascader demo: missing option value")
		}
		var selected string
		if err = v.Decode(&selected); err != nil {
			return content.Node{}, err
		}
		if selected != "draft" {
			label, ok, err := info.Option.Lookup("label")
			if err != nil {
				return content.Node{}, err
			}
			if !ok {
				return content.Node{}, fmt.Errorf("cascader demo: missing option label")
			}
			var text string
			if err = label.Decode(&text); err != nil {
				return content.Node{}, err
			}
			return content.Text(text), nil
		}
		role, ok := cascader.ContentRole(ctx)
		if !ok {
			return content.Node{}, fmt.Errorf("cascader demo: missing option content role")
		}
		id := role.PhysicalOwner + "-draft"
		return content.View(input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some("Go draft"), OnChange: changed, Attrs: templ.Attributes{"aria-label": "Cascader Go draft"}, Style: semantic.Style{"width": "112px", "max-width": "100%"}})), nil
	}
}

func CascaderScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	width := semantic.Style{"width": "320px", "max-width": "100%"}
	path := state.New("cascader-normal-path", []string{"root", "a"})
	ref := cascader.NewRef("cascader-normal-basic")
	basic := cascaderDemoColumn(
		cascader.New[string](cascader.Props[string]{Ref: ref, Bind: state.Bind(path), Options: cascaderDemoOptions(), Placeholder: "请选择项目路径", Style: width}),
		cascaderDemoControls(
			button.New(button.Props{ID: "cascader-normal-set", OnClick: event.Do[button.Click](state.Set(path, []string{"other", "c"}))}, antgo.Text("选择完整应用")),
			button.New(button.Props{ID: "cascader-normal-focus", OnClick: event.Do[button.Click](ref.Focus())}, antgo.Text("聚焦")),
			button.New(button.Props{ID: "cascader-normal-blur", OnClick: event.Do[button.Click](ref.Blur())}, antgo.Text("移开焦点")),
		),
	)
	selected := state.New("cascader-normal-multiple", [][]string{{"root", "a"}})
	panel := cascaderDemoColumn(
		cascader.Panel[string](cascader.PanelProps[string]{ID: "cascader-normal-panel", Options: cascaderDemoOptions(), DefaultValue: option.Some([]string{"root", "a"}), Style: semantic.Style{"max-width": "100%"}}),
		cascader.MultiplePanel[string](cascader.MultiplePanelProps[string]{ID: "cascader-normal-panel-multiple", Options: cascaderDemoOptions(), DefaultValue: option.Some([][]string{{"root", "a"}}), Style: semantic.Style{"max-width": "100%"}}),
	)
	result := state.New("cascader-normal-form-result", "提交后显示路径")
	finish, err := event.NewEndpoint[form.Submit[cascaderDemoForm]]("/events/cascader/normal/finish", func(_ context.Context, data form.Submit[cascaderDemoForm]) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(result, fmt.Sprint(data.Values.Path)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))
	formRef := form.NewRef("cascader-normal-form", option.Some(cascaderDemoForm{Path: []string{"root", "a"}}))
	formDemo := form.New(form.Props[cascaderDemoForm]{Ref: formRef, Layout: "vertical", OnFinish: finish.Binding()},
		form.Item(form.ItemProps{Name: form.Path("path"), Label: "项目路径"}, cascader.New[string](cascader.Props[string]{ID: "cascader-normal-field", Options: cascaderDemoOptions(), Placeholder: "选择表单路径", Style: width})),
		cascaderDemoControls(button.New(button.Props{ID: "cascader-normal-submit", HTMLType: button.Submit}, antgo.Text("提交")), button.New(button.Props{ID: "cascader-normal-reset", HTMLType: button.Reset}, antgo.Text("重置"))),
		input.New(input.Props{ID: "cascader-normal-form-result", Bind: state.Bind(result), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "Cascader form result"}, Style: width}),
	)
	body := func(revision string) templ.Component {
		return cascaderDemoColumn(
			element.New("span", element.Props{ID: "cascader-normal-revision"}, antgo.Text("内容版本："+revision)),
			cascader.Panel[string](cascader.PanelProps[string]{ID: "cascader-normal-content", Key: key.String("content"), DefaultValue: option.Some([]string{"root", "a"}), Options: []cascader.Option{{Value: "root", Label: content.Text("项目备注"), Children: []cascader.Option{{Value: "a", Label: content.Text("使用指南")}, {Value: "draft", Label: content.Text("备注")}, {Value: "b", Label: content.Text("内容版本 " + revision)}}}}, OptionRender: cascaderGoOption(event.Binding[input.Change]{}), Style: semantic.Style{"max-width": "100%"}}),
		)
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/cascader/normal/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("cascader-normal-region", body("1"))}}, nil
	}, event.WithRegions("cascader-normal-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	return []Scenario{
		{ID: "cascader-basic", Title: "路径选择与 Ref", Description: "逐级选择项目路径，使用方向键与 Enter 确认。按钮通过同一个 Bind 模型选择路径，Ref 控制真实输入框焦点。", Content: basic},
		{ID: "cascader-search", Title: "搜索完整路径", Description: "输入任一级的文字搜索路径，点击结果选择；禁用路径不会提交，清除按钮恢复空值。", Content: cascader.New[string](cascader.Props[string]{ID: "cascader-normal-search", Options: cascaderDemoOptions(), ShowSearch: true, Placeholder: "输入“指南”或“应用”", Style: width})},
		{ID: "cascader-multiple", Title: "级联多选", Description: "勾选父级联动选择子级，半选状态反映当前路径；标签可单独移除，模型保存路径数组。", Content: cascader.Multiple[string](cascader.MultipleProps[string]{ID: "cascader-normal-multiple", Options: cascaderDemoOptions(), Bind: state.Bind(selected), Placeholder: "选择多个项目路径", Style: width})},
		{ID: "cascader-panel", Title: "独立单选与多选面板", Description: "Panel 直接展示层级，不创建输入框。上方单选，下方多选；面板拥有各自独立的选择状态。", Content: panel},
		{ID: "cascader-form", Title: "Form 的类型化路径", Description: "Form 保存 []string 路径；提交通过 Go endpoint 显示类型化结果，重置恢复表单初值。", Content: formDemo},
		{ID: "cascader-content", Title: "真实 Go Input 与 Region", Description: "选项渲染真实 Go Input，并用内容角色派生物理 ID。输入草稿后刷新同身份 Region，可核对输入状态的保留。", Content: cascaderDemoColumn(cascaderDemoControls(button.New(button.Props{ID: "cascader-normal-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份面板"))), antgo.Region("cascader-normal-region", body("0")))},
	}, nil
}
