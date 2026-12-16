package demos

import (
	"context"
	"fmt"
	"io"
	"net/http"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/treeselect"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

const TreeSelectExample = `selected := state.New("selected-project", (*string)(nil))
treeselect.New(treeselect.Props[*string]{
    ID: "project-tree-select", Bind: state.Bind(selected), AllowClear: true,
    TreeDefaultExpandedKeys: treeselect.Keys([]string{"project"}),
    TreeData: []treeselect.Node{{
        Value: "project", Title: content.Text("项目"),
        Children: []treeselect.Node{
            {Value: "docs", Title: content.Text("文档")},
            {Value: "source", Title: content.Text("源码")},
        },
    }},
})
// 多选使用 []string；展开 keys 通过独立 Keys / BindKeys 声明。
// TreeTitleRender / TagRender 使用 NewRenderer 和明确的 Version。`

func treeselectText(value string) *string { return &value }

func treeselectNormalNodes() []treeselect.Node {
	return []treeselect.Node{
		{Value: "root", Title: content.Text("项目"), Children: []treeselect.Node{
			{Value: "a", Title: content.Text("使用指南")},
			{Value: "b", Title: content.Text("组件 API")},
			{Value: "disabled", Title: content.Text("归档（禁用）"), Disabled: true},
		}},
		{Value: "other", Title: content.Text("示例"), Children: []treeselect.Node{{Value: "c", Title: content.Text("完整应用")}}},
	}
}

func treeselectNormalColumn(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
}

func treeselectNormalControls(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px", "max-width": "100%"}}, children...)
}

type treeselectFormChoice struct {
	Value *string `json:"value"`
}
type treeselectFormValues struct {
	Choices []treeselectFormChoice `json:"choices"`
}

func treeselectSimpleNodes() []treeselect.Node {
	return []treeselect.Node{
		{Data: map[string]any{"id": 1, "pId": 0}, Value: "root", Title: content.Text("项目")},
		{Data: map[string]any{"id": 2, "pId": 1}, Value: "a", Title: content.Text("使用指南")},
		{Data: map[string]any{"id": 3, "pId": 1}, Value: "b", Title: content.Text("组件 API")},
		{Data: map[string]any{"id": 4, "pId": 0}, Value: "c", Title: content.Text("完整应用")},
	}
}

func treeselectGoTitle(changed event.Binding[input.Change]) func(context.Context, treeselect.TitleRenderInfo) (content.Node, error) {
	return func(ctx context.Context, info treeselect.TitleRenderInfo) (content.Node, error) {
		v, exists, err := info.Node.Lookup("value")
		if err != nil {
			return content.Node{}, err
		}
		if !exists {
			return content.Node{}, fmt.Errorf("treeselect demo: missing node value")
		}
		var value string
		if err = v.Decode(&value); err != nil {
			return content.Node{}, err
		}
		if value != "draft" {
			return info.Default, nil
		}
		return content.View(templ.ComponentFunc(func(child context.Context, w io.Writer) error {
			role, ok := treeselect.ContentRole(child)
			if !ok {
				return fmt.Errorf("treeselect demo: missing physical content role")
			}
			id := role.PhysicalOwner + "-draft"
			return input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some("Go draft"), OnChange: changed, Attrs: templ.Attributes{"aria-label": "TreeSelect Go draft"}, Style: semantic.Style{"width": "112px", "max-width": "100%"}}).Render(child, w)
		})), nil
	}
}

func TreeSelectScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	width := semantic.Style{"width": "320px", "max-width": "100%"}
	selected := state.New("treeselect-normal-value", treeselectText("a"))
	ref := treeselect.NewRef("treeselect-normal-single")
	single := treeselectNormalColumn(
		treeselect.New(treeselect.Props[*string]{Ref: ref, Bind: state.Bind(selected), TreeData: treeselectNormalNodes(), TreeDefaultExpandedKeys: treeselect.Keys([]string{"root"}), AllowClear: true, Placeholder: "请选择项目", Style: width}),
		treeselectNormalControls(
			button.New(button.Props{ID: "treeselect-normal-set", OnClick: event.Do[button.Click](state.Set(selected, treeselectText("c")))}, antgo.Text("选择完整应用")),
			button.New(button.Props{ID: "treeselect-normal-focus", OnClick: event.Do[button.Click](ref.Focus())}, antgo.Text("聚焦")),
			button.New(button.Props{ID: "treeselect-normal-blur", OnClick: event.Do[button.Click](ref.Blur())}, antgo.Text("移开焦点")),
		),
	)
	multiple := treeselectNormalColumn(
		treeselect.New(treeselect.Props[[]string]{ID: "treeselect-normal-multiple", Multiple: true, Bind: state.Bind(state.New("treeselect-normal-many", []string{"a"})), TreeData: treeselectNormalNodes(), TreeDefaultExpandAll: true, AllowClear: true, Placeholder: "选择多个项目", Style: width}),
		treeselect.New(treeselect.Props[[]string]{ID: "treeselect-normal-checked", TreeCheckable: true, Bind: state.Bind(state.New("treeselect-normal-checked", []string{"a"})), TreeData: treeselectNormalNodes(), TreeDefaultExpandedKeys: treeselect.Keys([]string{"root"}), ShowCheckedStrategy: treeselect.ShowParent, AllowClear: true, Placeholder: "勾选项目", Style: width}),
	)
	search := element.New("div", element.Props{ID: "treeselect-search-host", Style: semantic.Style{"position": "relative"}},
		treeselect.New(treeselect.Props[*string]{
			ID: "treeselect-normal-search", PopupContainer: "treeselect-search-host",
			TreeData: treeselectSimpleNodes(), TreeDataSimpleMode: treeselect.SimpleModeConfig{RootPID: option.Some[any](0)},
			ShowSearch: treeselect.SearchConfig{TreeNodeFilterProp: option.Some("title")},
			AllowClear: true, Placeholder: "搜索“指南”或“应用”", Style: width,
		}),
	)
	rows := make([]treeselect.Node, 100)
	for i := range rows {
		rows[i] = treeselect.Node{Value: fmt.Sprintf("row-%03d", i), Title: content.Text(fmt.Sprintf("资源 %03d", i))}
	}
	virtualRef := treeselect.NewRef("treeselect-normal-virtual")
	expanded := state.New("treeselect-normal-expanded", []string{"root"})
	var load event.Binding[treeselect.Load]
	lazy := func(loaded bool) templ.Component {
		node := treeselect.Node{Value: "lazy", Title: content.Text("按需加载"), IsLeaf: option.Some(false)}
		if loaded {
			node.Children = []treeselect.Node{{Value: "loaded", Title: content.Text("已加载的资源"), IsLeaf: option.Some(true)}}
		}
		return treeselect.New(treeselect.Props[*string]{ID: "treeselect-normal-lazy", Key: key.String("normal-lazy"), TreeData: []treeselect.Node{node}, LoadData: load, AllowClear: true, Placeholder: "展开“按需加载”", Style: width})
	}
	loadEndpoint, err := event.NewEndpoint[treeselect.Load]("/events/treeselect/normal/load", func(context.Context, treeselect.Load) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("treeselect-normal-lazy-region", lazy(true))}}, nil
	}, event.WithRegions("treeselect-normal-lazy-region"))
	if err != nil {
		return nil, err
	}
	load = loadEndpoint.Binding()
	mux.Handle(loadEndpoint.Path(), app.EventHandler(loadEndpoint))
	stateDemo := treeselectNormalColumn(
		treeselect.New(treeselect.Props[*string]{ID: "treeselect-normal-expanded", TreeData: treeselectNormalNodes(), BindExpanded: treeselect.BindKeys(state.Bind(expanded)), TreeLine: true, Style: width}),
		treeselectNormalControls(button.New(button.Props{ID: "treeselect-normal-expand", OnClick: event.Do[button.Click](state.Set(expanded, []string{"root", "other"}))}, antgo.Text("展开全部分支")), button.New(button.Props{ID: "treeselect-normal-collapse", OnClick: event.Do[button.Click](state.Set(expanded, []string{}))}, antgo.Text("收起分支"))),
		treeselect.New(treeselect.Props[*string]{Ref: virtualRef, TreeData: rows, Virtual: option.Some(true), ListHeight: option.Some(168.0), AllowClear: true, Placeholder: "100 个虚拟树节点", Style: width, PopupRender: func(_ context.Context, info treeselect.PopupRenderInfo) (templ.Component, error) {
			return element.New("div", element.Props{Style: semantic.Style{"width": "100%"}},
				button.New(button.Props{ID: "treeselect-normal-scroll", OnClick: event.Do[button.Click](virtualRef.ScrollTo(treeselect.ScrollConfig{Key: option.Some[any]("row-079"), Align: treeselect.ScrollTop})), Events: event.DOMEvents{{Type: event.MouseDown, PreventDefault: true, StopPropagation: true, Binding: event.Do[event.DOMEvent](virtualRef.Focus())}}}, antgo.Text("定位资源 079")),
				info.Origin,
			), nil
		}}),
		antgo.Region("treeselect-normal-lazy-region", lazy(false)),
	)
	result := state.New("treeselect-normal-form-result", "提交后显示类型化结果")
	finish, err := event.NewEndpoint[form.Submit[treeselectFormValues]]("/events/treeselect/normal/finish", func(_ context.Context, data form.Submit[treeselectFormValues]) (event.Result, error) {
		if len(data.Values.Choices) != 1 {
			return event.Result{}, fmt.Errorf("treeselect demo: expected one typed choice")
		}
		text := "未选择"
		if data.Values.Choices[0].Value != nil {
			text = *data.Values.Choices[0].Value
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(result, text))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))
	formRef := form.NewRef("treeselect-normal-form", option.Some(treeselectFormValues{Choices: []treeselectFormChoice{{Value: treeselectText("a")}}}))
	formDemo := form.New(form.Props[treeselectFormValues]{Ref: formRef, Layout: "vertical", OnFinish: finish.Binding()},
		form.Item(form.ItemProps{Name: form.Path("choices", 0, "value"), Label: "项目"}, treeselect.New(treeselect.Props[*string]{ID: "treeselect-normal-field", TreeData: treeselectNormalNodes(), TreeDefaultExpandAll: true, AllowClear: true, Style: width})),
		treeselectNormalControls(button.New(button.Props{ID: "treeselect-normal-submit", HTMLType: button.Submit}, antgo.Text("提交")), button.New(button.Props{ID: "treeselect-normal-reset", HTMLType: button.Reset}, antgo.Text("重置"))),
		input.New(input.Props{ID: "treeselect-normal-form-result", Bind: state.Bind(result), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "TreeSelect form result"}, Style: width}),
	)
	contentProps := treeselect.Props[*string]{Ref: treeselect.NewRef("treeselect-normal-content"), Key: key.String("content"), TreeData: []treeselect.Node{{Value: "root", Title: content.Text("项目备注"), Children: []treeselect.Node{{Value: "a", Title: content.Text("使用指南")}, {Value: "draft", Title: content.Text("备注")}}}}, DefaultValue: option.Some(treeselectText("a")), TreeDefaultExpandAll: true, TreeTitleRender: treeselectGoTitle(event.Binding[input.Change]{}), Style: width}
	contentProps.PopupRender = func(_ context.Context, info treeselect.PopupRenderInfo) (templ.Component, error) {
		return element.New("div", element.Props{Style: semantic.Style{"width": "100%"}},
			info.Origin,
			input.New(input.Props{ID: "treeselect-normal-popup-note", Key: key.String("popup-note"), DefaultValue: option.Some("浮层备注"), Attrs: templ.Attributes{"aria-label": "TreeSelect popup note"}, Style: semantic.Style{"width": "100%"}}),
		), nil
	}
	renderer, err := treeselect.NewRenderer("/queries/treeselect/normal/content", contentProps, treeselect.RendererConfig{Version: "treeselect-normal-content-v1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	body := func(revision string) templ.Component {
		return treeselectNormalColumn(element.New("span", element.Props{ID: "treeselect-normal-revision"}, antgo.Text("内容版本："+revision)), renderer.TreeSelect())
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/treeselect/normal/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("treeselect-normal-region", body("1"))}}, nil
	}, event.WithRegions("treeselect-normal-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	return []Scenario{
		{ID: "treeselect-single", Title: "单选、模型与 Ref", Description: "在树中选择一个项目，按钮更新同一个 nullable 模型；Ref 聚焦真实输入，清除保留原 undefined 事件语义。", Content: single},
		{ID: "treeselect-checked", Title: "多选与级联勾选", Description: "上方直接多选，下方勾选父子联动。SHOW_PARENT 合并完整分支的标签，标签可单独移除。", Content: multiple},
		{ID: "treeselect-search", Title: "搜索与 simpleMode", Description: "PopupContainer 让弹层挂载到当前示例。平铺 id/pId 数据构成树，按 title 搜索并保留祖先层级。输入“无匹配”查看空状态，再改为“指南”即可恢复结果并选择；清空搜索显示完整树。", Content: search},
		{ID: "treeselect-state", Title: "展开、虚拟树与异步节点", Description: "展开 keys 与所选值独立绑定。虚拟树通过真实 Tree Ref 定位；展开按需节点时由 Go endpoint 回填子项。", Content: stateDemo},
		{ID: "treeselect-form", Title: "Form 的类型化选择", Description: "Form 使用数组内的 nullable 字段。提交在 Go 中接收原业务值，重置恢复初值。", Content: formDemo},
		{ID: "treeselect-content", Title: "Go 标题内容与 Region", Description: "打开树后可编辑真实 Go Input。Renderer 有明确 Version；每个内容角色用 PhysicalOwner 派生 ID，刷新同身份 Region 保留草稿。", Content: treeselectNormalColumn(button.New(button.Props{ID: "treeselect-normal-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份树")), antgo.Region("treeselect-normal-region", body("0")))},
	}, nil
}
