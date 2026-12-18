package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/autocomplete"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/carousel"
	"github.com/haokejie/antgo-ui/components/cascader"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/drawer"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/skeleton"
	"github.com/haokejie/antgo-ui/components/tabs"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/components/tree"
	"github.com/haokejie/antgo-ui/components/treeselect"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"
	"strings"

	"github.com/a-h/templ"
)

func workflowButton(id, label string, action event.Action) templ.Component {
	return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](action)}, antgo.Text(label))
}

func workflowText(tag, id, label string) templ.Component {
	return element.HTML(tag)(templ.Attributes{"id": id}, antgo.Text(label))
}

func remoteWorkflowOptions(mux *http.ServeMux, app *antgo.App, name string, options []selectbox.SearchOption) (*selectbox.OptionsSource, error) {
	source, err := selectbox.NewOptionsSource("/events/workflows/"+name, func(_ context.Context, query selectbox.SearchChange) ([]selectbox.SearchOption, error) {
		var matches []selectbox.SearchOption
		for _, item := range options {
			if strings.Contains(strings.ToLower(item.Label), strings.ToLower(strings.TrimSpace(query.Search))) {
				matches = append(matches, item)
			}
		}
		return matches, nil
	})
	if err == nil {
		mux.Handle(source.Path(), app.EventHandler(source))
	}
	return source, err
}

type workflowDraft struct {
	Owner, Search, Notes string
	Tags                 []string
	Rows                 []workflowRow
}

type workflowRow struct{ Name string }

func WorkflowFields(mux *http.ServeMux, app *antgo.App) (Scenario, error) {
	options := []selectbox.SearchOption{{Value: "ada", Label: "Ada"}, {Value: "bea", Label: "Bea"}, {Value: "cy", Label: "Cy", Disabled: true}}
	owners, err := remoteWorkflowOptions(mux, app, "owners", options)
	if err != nil {
		return Scenario{}, err
	}
	suggestions, err := remoteWorkflowOptions(mux, app, "suggestions", options)
	if err != nil {
		return Scenario{}, err
	}
	received := state.New("workflow-saved-model", "")
	save, err := event.NewEndpoint("/events/workflows/save", func(_ context.Context, result form.Submit[workflowDraft]) (event.Result, error) {
		draft := result.Values
		return event.Result{Commands: []event.Command{event.Send(state.Set(received, fmt.Sprintf("%s | %s | %s | %s | %d", draft.Owner, draft.Search, draft.Notes, strings.Join(draft.Tags, ","), len(draft.Rows))))}}, nil
	})
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(save.Path(), app.EventHandler(save))
	ref := form.NewRef("workflow-form", option.Some(workflowDraft{
		Owner: "ada", Notes: "第一行\n第二行", Tags: []string{"release"}, Rows: []workflowRow{{Name: "验收记录"}},
	}))
	field := func(name, label string, children ...templ.Component) templ.Component {
		return form.Item(form.ItemProps{Name: form.Path(name), Label: label}, children...)
	}
	renderer, err := form.NewListFieldsRenderer("/events/workflows/fields", "workflow-fields", form.Props[workflowDraft]{Ref: ref, Class: "docs-form", Layout: "vertical", OnFinish: save.Binding()}, func() templ.Component {
		return form.List(form.ListProps{Name: form.Path("Rows")}, func(rows []form.ListField, ops form.ListOperations) templ.Component {
			children := make([]templ.Component, 0, len(rows)+1)
			for _, row := range rows {
				children = append(children, form.Item(form.ItemProps{Name: row.Path("Name"), Label: fmt.Sprintf("记录 %d", row.Index+1)},
					input.New(input.Props{ID: "workflow-row-" + row.Key, Prefix: content.Text("记录")})))
			}
			children = append(children, workflowButton("workflow-add", "新增记录", ops.Add(workflowRow{})))
			return antgo.Group(children...)
		})
	})
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	return Scenario{ID: "workflow-fields-demo", Title: "远程候选与动态表单", Description: "搜索负责人和建议，编辑原生备注、标签与记录。刷新记录后提交当前草稿。", Wide: true, Content: antgo.Group(
		workflowButton("workflow-refresh-list", "刷新记录", renderer.Refresh()),
		renderer.Form(
			field("Owner", "负责人", selectbox.New(selectbox.Props[string]{ID: "workflow-owner", OptionsSource: owners, Options: []selectbox.Option{{Value: "ada", Label: content.Text("Ada")}}})),
			field("Search", "搜索建议", autocomplete.New(autocomplete.Props[string]{ID: "workflow-search", OptionsSource: suggestions})),
			field("Notes", "备注", form.CustomControl[string](form.CustomControlProps{ID: "workflow-notes", Tag: "textarea", Attrs: templ.Attributes{"class": "demo-native-control", "rows": 2}})),
			field("Tags", "标签", form.CustomControl[[]string](form.CustomControlProps{ID: "workflow-tags", Tag: "select", Multiple: true, Attrs: templ.Attributes{"class": "demo-native-control", "size": 2}, Options: []form.ControlOption{{Value: "release", Label: "发布"}, {Value: "review", Label: "评审"}}})),
			button.New(button.Props{ID: "workflow-save", HTMLType: button.Submit}, antgo.Text("提交调整")),
			button.New(button.Props{ID: "workflow-reset", HTMLType: button.Reset}, antgo.Text("重置表单")),
		),
		input.New(input.Props{ID: "workflow-saved", ReadOnly: true, Bind: state.Bind(received)}),
	)}, nil
}

func WorkflowOverlays(mux *http.ServeMux, app *antgo.App) (Scenario, error) {
	options, err := remoteWorkflowOptions(mux, app, "drawer-options", []selectbox.SearchOption{{Value: "go", Label: "Go 项目"}})
	if err != nil {
		return Scenario{}, err
	}
	dialog, panel := state.New("workflow-dialog-open", false), state.New("workflow-drawer-open", false)
	const region = "workflow-drawer-region"
	drawerBody := drawer.New(drawer.Props{
		ID: "workflow-drawer", Title: content.Text("编辑项目"), Bind: state.Bind(panel), DestroyOnHidden: option.Some(true),
		OnClose: event.Do[drawer.Close](state.Set(panel, false)),
	},
		selectbox.New(selectbox.Props[string]{ID: "workflow-drawer-select", OptionsSource: options, Placeholder: "选择项目"}),
		datepicker.New(datepicker.Props{ID: "workflow-drawer-date", Placeholder: "选择日期", Format: datepicker.MaskFormat("YYYY-MM-DD")}),
	)
	remove, err := event.NewEndpoint("/events/workflows/remove-drawer", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(region, antgo.Text("编辑面板已移除"))}}, nil
	}, event.WithRegions(region))
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(remove.Path(), app.EventHandler(remove))
	return Scenario{ID: "workflow-overlay-demo", Title: "嵌套编辑面板", Description: "在对话框里打开抽屉，选择项目和日期。Escape 依次关闭当前下拉、抽屉和对话框。", Content: antgo.Group(
		workflowButton("workflow-open-dialog", "打开项目对话框", state.Set(dialog, true)),
		config.Provider(config.Props{Theme: &theme.Config{Token: theme.Token{"motion": false}}},
			modal.New(modal.Props{
				ID: "workflow-dialog", Title: content.Text("项目对话框"), Bind: state.Bind(dialog),
				FocusTriggerAfterClose: option.Some(true), OnCancel: event.Do[event.DOMEvent](state.Set(dialog, false)),
			},
				workflowButton("workflow-open-drawer", "打开编辑抽屉", state.Set(panel, true)),
				button.New(button.Props{ID: "workflow-remove-drawer", OnClick: remove.Binding()}, antgo.Text("移除编辑面板")),
				antgo.Region(region, drawerBody),
			),
		),
	)}, nil
}

func WorkflowActivation(mux *http.ServeMux, app *antgo.App) (Scenario, error) {
	add := func(name, text string) (*content.AsyncSource, error) {
		source, err := content.NewAsyncSource("/events/workflows/"+name, "workflow-"+name+"-slot", func(context.Context) (templ.Component, error) {
			return workflowText("strong", "workflow-"+name+"-ready", text), nil
		})
		if err == nil {
			mux.Handle(source.Path(), app.EventHandler(source))
		}
		return source, err
	}
	pane, err := add("pane", "服务端生成的发布列表")
	if err != nil {
		return Scenario{}, err
	}
	hint, err := add("hint", "服务端生成的提示")
	if err != nil {
		return Scenario{}, err
	}
	card, err := add("card", "服务端生成的详情")
	if err != nil {
		return Scenario{}, err
	}
	uniqueHint, err := add("unique-hint", "共享提示已加载")
	if err != nil {
		return Scenario{}, err
	}
	uniqueCard, err := add("unique-card", "共享详情已加载")
	if err != nil {
		return Scenario{}, err
	}
	selected := state.New("workflow-menu-selected", []string{"plan"})
	opened := state.New("workflow-menu-open", []string{})
	return Scenario{ID: "workflow-activation-demo", Title: "首次打开时加载业务内容", Description: "从溢出菜单查看发布记录，或打开提示与详情。菜单图标随选中项和分支展开状态切换。", Wide: true, Content: antgo.Group(
		tabs.New(tabs.Props{ID: "workflow-tabs", Style: semantic.Style{"width": "290px", "max-width": "100%"}, Items: []tabs.Item{
			{Key: "intro", Label: content.Text("项目概览"), Body: content.Text("选择其他标签页查看内容")},
			{Key: "owners", Label: content.Text("项目成员"), Body: content.Text("项目成员列表")},
			{Key: "calendar", Label: content.Text("计划日历"), Body: content.Text("计划日期")},
			{Key: "releases", Label: content.Text("发布记录"), BodySource: pane},
		}, More: &tabs.More{Arrow: option.Some(true), Trigger: []string{"click"}, PopupRender: func(origin content.Node) content.Node {
			return content.View(element.New("div", element.Props{ID: "workflow-tab-options"}, workflowText("strong", "workflow-tab-options-heading", "更多页面"), origin.Component()))
		}}}),
		menu.New(menu.Props{ID: "workflow-menu", Mode: menu.Inline, BindSelectedKeys: state.Bind(selected), BindOpenKeys: state.Bind(opened), Items: []menu.Item{
			{Key: key.String("plan"), Label: content.Text("规划"), ItemIcon: menu.IconFunc(func(info menu.IconInfo) content.Node {
				if info.IsSelected {
					return content.View(icons.CheckCircleOutlined())
				}
				return content.View(icons.MinusCircleOutlined())
			})},
			{Key: key.String("work"), Type: menu.SubMenu, Label: content.Text("工作区"), ExpandIcon: menu.IconFunc(func(info menu.IconInfo) content.Node {
				if info.IsOpen {
					return content.View(icons.MinusOutlined())
				}
				return content.View(icons.PlusOutlined())
			}), Children: []menu.Item{{Key: key.String("record"), Label: content.Text("记录")}}},
		}}),
		tooltip.New(tooltip.Props{ID: "workflow-tooltip", TriggerID: "workflow-tooltip-trigger", Trigger: []string{"click"}, ContentSource: hint}, antgo.Text("加载提示")),
		popover.New(popover.Props{ID: "workflow-popover", TriggerID: "workflow-popover-trigger", Trigger: []string{"click"}, Title: content.Text("详情"), ContentSource: card}, antgo.Text("加载详情")),
		tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "workflow-unique"},
			tooltip.New(tooltip.Props{ID: "workflow-unique-tooltip", TriggerID: "workflow-unique-tooltip-trigger", Trigger: []string{"click"}, ContentSource: uniqueHint}, antgo.Text("共享提示")),
			popover.New(popover.Props{ID: "workflow-unique-popover", TriggerID: "workflow-unique-popover-trigger", Unique: option.Some(true), Trigger: []string{"click"}, Title: content.Text("项目"), ContentSource: uniqueCard}, antgo.Text("共享详情")),
		),
	)}, nil
}

func WorkflowDisplay() Scenario {
	main, nav := carousel.NewRef("workflow-carousel"), carousel.NewRef("workflow-carousel-nav")
	slides := []carousel.Slide{
		{Width: option.Some(144.0), Content: antgo.Text("设计")},
		{Width: option.Some(180.0), Content: antgo.Text("实现")},
		{Width: option.Some(132.0), Content: antgo.Text("联调")},
		{Width: option.Some(168.0), Content: antgo.Text("发布")},
	}
	navSlides := []carousel.Slide{
		{Content: antgo.Text("设计")}, {Content: antgo.Text("实现")},
		{Content: antgo.Text("联调")}, {Content: antgo.Text("发布")},
	}
	return Scenario{ID: "workflow-display-demo", Title: "发布阶段与详情摘要", Description: "宽屏显示较多阶段，窄屏缩减可见项。拖动主轮播或点击缩略导航，查看对应阶段。摘要内容可展开，也可在截断时打开提示。", Wide: true, Content: antgo.Group(
		carousel.New(carousel.Props{Ref: main, AsNavFor: nav, Slides: slides, VariableWidth: option.Some(true), CenterMode: option.Some(true), CenterPadding: "24px", LazyLoad: carousel.LazyOnDemand, Arrows: true, SlidesToShow: option.Some(3.0), Responsive: []carousel.Breakpoint{{MaxWidth: 700, SlidesToShow: option.Some(1.0), CenterPadding: "12px"}}}),
		carousel.New(carousel.Props{Ref: nav, AsNavFor: main, Slides: navSlides, SlidesToShow: option.Some(3.0), FocusOnSelect: option.Some(true), LazyLoad: carousel.LazyProgressive, Infinite: option.Some(false), Responsive: []carousel.Breakpoint{{MaxWidth: 700, SlidesToShow: option.Some(2.0), Dots: option.Some(false)}}}),
		typography.Paragraph(typography.ParagraphProps{Props: typography.Props{ID: "workflow-summary", Style: semantic.Style{"max-width": "380px"}, Nodes: []content.Node{
			content.Text("发布摘要 · "), content.View(element.HTML("strong")(nil, antgo.Text("跨组件联调"))),
			content.Text("。本次发布包含远程筛选、表单草稿、异步内容和独立主题，所有修改已进入验证流程。"),
		}}, Ellipsis: typography.EllipsisConfig{Expandable: "collapsible", Tooltip: true, Suffix: option.Some(" 完"), Measurement: func(typography.Role) content.Node {
			return content.View(element.HTML("strong")(nil, antgo.Text("跨组件联调")))
		}}}),
	)}
}

func WorkflowThemes() Scenario {
	const scope, prefix = "workflow-basic-theme", "work"
	dark := theme.Config{Hashed: option.Some(false), ZeroRuntime: option.Some(true), Algorithm: []theme.Algorithm{theme.DarkAlgorithm}, CSSVar: &theme.CSSVar{Prefix: option.Some("workflow")}, Token: theme.Token{"padding": 12}}
	light := theme.Config{Hashed: option.Some(true), ZeroRuntime: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("workflow-light")}, Token: theme.Token{"padding": 20}}
	return Scenario{ID: "workflow-theme-demo", Title: "独立主题下的布局和占位", Description: "ZeroRuntime 范围为自定义前缀预载样式。切换主题后，布局间距、空状态和骨架占位随变量更新。", Content: antgo.Group(
		// Register once against the root aliases shared by both variable prefixes.
		button.Styles(prefix+"-btn"), flex.Styles(prefix+"-flex"), empty.Styles(prefix+"-empty"), skeleton.Styles(prefix+"-skeleton"),
		config.Provider(config.Props{ID: scope, PrefixCls: prefix, Theme: &dark},
			themePanel("workflow-theme-panel", "局部主题",
				workflowButton("workflow-light", "使用浅色样式", config.SetTheme(scope, light)),
				workflowButton("workflow-dark", "使用暗色样式", config.SetTheme(scope, dark)),
				flex.New(flex.Props{ID: "workflow-flex", Gap: "middle", Wrap: true},
					empty.New(empty.Props{ID: "workflow-empty", Image: empty.PresentedImageSimple(), Description: content.Text("暂无发布记录")}),
					skeleton.Button(skeleton.ElementProps{ID: "workflow-skeleton", Active: true}),
				),
			),
		),
	)}
}

func WorkflowBranches(mux *http.ServeMux, app *antgo.App) (Scenario, error) {
	const treeRegion, selectRegion, pathRegion = "workflow-tree-region", "workflow-tree-select-region", "workflow-path-region"
	var treeLoad event.Binding[tree.NodeInfo[string]]
	var selectLoad event.Binding[treeselect.Load]
	var pathLoad event.Binding[cascader.LoadData]
	treeBody := func(loaded bool) templ.Component {
		lazy := tree.Node{Key: "products", Title: content.Text("产品目录"), IsLeaf: option.Some(false)}
		if loaded {
			lazy.Children = []tree.Node{{Key: "atlas", Title: content.Text("Atlas 项目")}}
		}
		return tree.New(tree.Props[string]{ID: "workflow-tree", TreeData: []tree.Node{lazy, {Key: "home", Title: content.Text("常用目录")}}, DefaultSelectedKeys: option.Some([]string{"home"}), LoadData: treeLoad})
	}
	selectBody := func(loaded bool) templ.Component {
		lazy := treeselect.Node{Value: "products", Title: content.Text("产品资源"), IsLeaf: option.Some(false)}
		if loaded {
			lazy.Children = []treeselect.Node{{Value: "atlas", Title: content.Text("Atlas 资源")}}
		}
		return treeselect.New(treeselect.Props[string]{ID: "workflow-tree-select", TreeData: []treeselect.Node{lazy, {Value: "home", Title: content.Text("常用资源")}}, DefaultValue: option.Some("home"), LoadData: selectLoad})
	}
	pathBody := func(loaded bool) templ.Component {
		lazy := cascader.Option{Value: "products", Label: content.Text("产品分类"), IsLeaf: option.Some(false)}
		if loaded {
			lazy.Children = []cascader.Option{{Value: "atlas", Label: content.Text("Atlas 分类")}}
		}
		return cascader.New(cascader.Props[string]{ID: "workflow-path", Options: []cascader.Option{lazy, {Value: "home", Label: content.Text("常用分类")}}, DefaultValue: option.Some([]string{"home"}), LoadData: pathLoad})
	}
	treeEndpoint, err := event.NewEndpoint("/events/workflows/tree", func(context.Context, tree.NodeInfo[string]) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(treeRegion, treeBody(true))}}, nil
	}, event.WithKind(event.Query), event.WithRegions(treeRegion))
	if err != nil {
		return Scenario{}, err
	}
	treeLoad = treeEndpoint.Binding()
	mux.Handle(treeEndpoint.Path(), app.EventHandler(treeEndpoint))
	selectEndpoint, err := event.NewEndpoint("/events/workflows/tree-select", func(context.Context, treeselect.Load) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(selectRegion, selectBody(true))}}, nil
	}, event.WithKind(event.Query), event.WithRegions(selectRegion))
	if err != nil {
		return Scenario{}, err
	}
	selectLoad = selectEndpoint.Binding()
	mux.Handle(selectEndpoint.Path(), app.EventHandler(selectEndpoint))
	pathEndpoint, err := event.NewEndpoint("/events/workflows/path", func(context.Context, cascader.LoadData) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(pathRegion, pathBody(true))}}, nil
	}, event.WithKind(event.Query), event.WithRegions(pathRegion))
	if err != nil {
		return Scenario{}, err
	}
	pathLoad = pathEndpoint.Binding()
	mux.Handle(pathEndpoint.Path(), app.EventHandler(pathEndpoint))
	reload, err := event.NewEndpoint("/events/workflows/reload-branches", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{
			event.Replace(treeRegion, treeBody(false)),
			event.Replace(selectRegion, selectBody(false)),
			event.Replace(pathRegion, pathBody(false)),
		}}, nil
	}, event.WithRegions(treeRegion, selectRegion, pathRegion))
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(reload.Path(), app.EventHandler(reload))
	return Scenario{ID: "workflow-branch-demo", Title: "按需加载资源分支", Description: "展开产品目录、产品资源或产品分类，从服务端获取子项。已选的常用项会保留，加载失败时可再次展开。", Content: antgo.Group(
		button.New(button.Props{ID: "workflow-reload-branches", OnClick: reload.Binding()}, antgo.Text("刷新资源入口")),
		antgo.Region(treeRegion, treeBody(false)),
		antgo.Region(selectRegion, selectBody(false)),
		antgo.Region(pathRegion, pathBody(false)),
	)}, nil
}
