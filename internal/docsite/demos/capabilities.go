package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/cascader"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/drawer"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/image"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/components/timepicker"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/components/transfer"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"

	"github.com/a-h/templ"
)

func demoNative(tag, marker string) element.Renderer {
	return func(attrs templ.Attributes, body templ.Component) templ.Component {
		attrs["data-demo-native"] = marker
		return element.HTML(tag)(attrs, body)
	}
}

type projectQuery struct {
	Status string     `json:"status"`
	Due    date.Value `json:"due"`
}
type projectRecord struct {
	Key, Name, Status, Due, Owner string
}

func QueryAndEdit(mux *http.ServeMux, app *antgo.App) (Scenario, error) {
	now, err := date.Date(2026, 11, 12)
	if err != nil {
		return Scenario{}, err
	}
	list := table.NewRef("cap-projects")
	queryResult := state.New("cap-query-result-model", "可按状态和日期查询")
	loading := state.New("cap-projects-loading-model", false)
	statusOptions, err := remoteWorkflowOptions(mux, app, "project-status", []selectbox.SearchOption{{Value: "active", Label: "进行中"}, {Value: "done", Label: "已完成"}})
	if err != nil {
		return Scenario{}, err
	}
	filter := func(property string) expr.Expression {
		return expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal(property)), expr.Get(expr.Value(), expr.Literal("value")))
	}
	query, err := event.NewEndpoint("/events/capabilities/projects/query", func(_ context.Context, data form.Submit[projectQuery]) (event.Result, error) {
		c := data.Values
		statuses, days := []string{}, []string{}
		if c.Status != "" {
			statuses = append(statuses, c.Status)
		}
		if value, ok := c.Due.Civil(); ok {
			days = append(days, fmt.Sprintf("%04d-%02d-%02d", value.Year, value.Month, value.Day))
		}
		status, due := list.Filter("status"), list.Filter("due")
		return event.Result{Commands: []event.Command{
			event.Send(status.SetSelectedKeys(statuses)), event.Send(status.Confirm()),
			event.Send(due.SetSelectedKeys(days)), event.Send(due.Confirm()),
			event.Send(state.Set(queryResult, fmt.Sprintf("已查询 %s %v", c.Status, days))),
		}}, nil
	})
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(query.Path(), app.EventHandler(query))
	props := table.Props[projectRecord]{
		Ref: list, RowKey: "Key",
		DataSource: []projectRecord{
			{"atlas", "Atlas 工作台", "active", "2026-11-12", "Lin"},
			{"beacon", "Beacon 发布", "done", "2026-11-13", "Chen"},
			{"relay", "Relay 数据同步", "active", "2026-11-13", "Wang"},
		},
		PopupContainer: "cap-list-popups",
		Column:         &table.Column[projectRecord]{Ellipsis: true},
		LoadingConfig:  &spin.Props{ID: "cap-projects-loading", Bind: state.Bind(loading), Tip: content.Text("正在加载项目"), Size: spin.Large},
		Pagination:     &table.PaginationConfig{DefaultPageSize: option.Some(3.0), PageSizeOptions: []any{1, 2, 3}},
		RowHoverable:   option.Some(true),
		Locale:         map[string]string{"triggerAsc": "按项目名升序", "triggerDesc": "按项目名降序", "cancelSort": "取消项目名排序", "filterConfirm": "筛选", "emptyText": "没有符合条件的项目"},
		Components:     table.Components{Table: demoNative("table", "table"), HeaderCell: demoNative("th", "heading"), BodyRow: demoNative("div", "project-row"), BodyCell: demoNative("div", "project-cell")},
		Virtual:        true,
		Scroll:         &table.ScrollConfig{X: 720, Y: 245},
		Expandable: table.Expandable[projectRecord, string]{
			ExpandIcon: func(_ context.Context, info table.ExpandIconInfo[projectRecord]) (content.Node, error) {
				icon := icons.PlusOutlined()
				if info.Expanded {
					icon = icons.MinusOutlined()
				}
				return content.View(icon), nil
			},
			ExpandedRowClassName: func(projectRecord, int, int) string { return "project-edit-detail" },
			ExpandedRowRender: func(_ context.Context, record projectRecord, _, _ int, _ bool) (content.Node, error) {
				note := state.New("cap-note-"+record.Key, record.Owner)
				return content.View(input.New(input.Props{ID: "cap-note-" + record.Key, Bind: state.Bind(note), Attrs: templ.Attributes{"aria-label": record.Name + "备注"}})), nil
			},
		},
		Columns: []table.Column[projectRecord]{
			{Key: "name", DataIndex: "Name", Title: content.Text("项目"), Width: 250, MinWidth: option.Some(180.0), Ellipsis: true, Sorter: expr.Call("subtract", expr.Call("length", expr.Get(expr.Get(expr.Value(), expr.Literal("record1")), expr.Literal("Name"))), expr.Call("length", expr.Get(expr.Get(expr.Value(), expr.Literal("record2")), expr.Literal("Name")))), ShowSorterTooltip: table.SorterTooltipOptions{Target: "sorter-icon"}},
			{Key: "status", DataIndex: "Status", Title: content.Text("状态"), Width: 145, OnFilter: filter("Status"), Filters: []table.Filter{{Text: "进行中", Value: "active", Label: content.View(element.HTML("strong")(nil, antgo.Text("进行中")))}, {Text: "已完成", Value: "done"}}},
			{Key: "due", DataIndex: "Due", Title: content.Text("到期日期"), Width: 145, OnFilter: filter("Due"), Filters: []table.Filter{{Text: "2026-11-12", Value: "2026-11-12"}, {Text: "2026-11-13", Value: "2026-11-13"}}},
			{Key: "owner", DataIndex: "Owner", Title: content.Text("负责人"), Responsive: []grid.Breakpoint{grid.MD}, Width: 180},
		},
	}
	renderer, err := table.NewRenderer("/events/capabilities/projects/table", props, table.RendererConfig[projectRecord]{Version: "projects@1"})
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	const tableRegion = "cap-project-table-region"
	refresh, err := event.NewEndpoint("/events/workflows/project-refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(tableRegion, renderer.Table())}}, nil
	}, event.WithRegions(tableRegion))
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	dayField := datepicker.Props{ID: "cap-project-date", Now: now, ShowNow: option.Some(false), Format: []any{"YYYY-MM-DD", "YYYY/M/D"}, Components: datepicker.Components{Input: demoNative("input", "date-input")}, Presets: []datepicker.Preset{{Label: content.Text("今天"), Value: datepicker.PresetDays(0)}, {Label: content.Text("明天"), Value: datepicker.PresetDays(1)}}}
	return Scenario{ID: "capability-query-edit", Title: "查询并编辑项目", Description: "用状态与日期查询项目，调整窗口宽度查看负责人列。展开项目后可编辑备注。", Wide: true, Content: antgo.Group(
		element.HTML("div")(templ.Attributes{"id": "cap-list-popups"}, nil),
		form.New(form.Props[projectQuery]{ID: "cap-project-query", Layout: "inline", OnFinish: query.Binding()},
			form.Item(form.ItemProps{Name: form.Path("status"), Label: "状态"}, selectbox.New(selectbox.Props[string]{ID: "cap-status", Style: semantic.Style{"width": "150px"}, Placeholder: "全部状态", Options: []selectbox.Option{{Value: "active", Label: content.Text("进行中")}, {Value: "done", Label: content.Text("已完成")}}, OptionsSource: statusOptions, PopupContainer: "cap-list-popups", ShowAction: []string{"focus"}, ShowScrollBar: "optional", Components: selectbox.Components{Root: demoNative("section", "select-root"), Input: demoNative("input", "select-input")}})),
			form.Item(form.ItemProps{Name: form.Path("due"), Label: "到期日期"}, datepicker.New(dayField)),
			button.New(button.Props{ID: "cap-project-submit", HTMLType: button.Submit}, antgo.Text("查询")),
		),
		input.New(input.Props{ID: "cap-query-result", Bind: state.Bind(queryResult), ReadOnly: true}),
		button.New(button.Props{ID: "cap-project-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新表格")),
		workflowButton("cap-project-loading-start", "显示加载状态", state.Set(loading, true)),
		workflowButton("cap-project-loading-stop", "结束加载", state.Set(loading, false)),
		config.Provider(config.Props{Pagination: &config.PaginationConfig{SizeChanger: &config.PaginationSizeChanger{PopupContainer: "cap-list-popups", PopupClassName: "cap-project-page-size", ShowSearch: option.Some(false)}}}, antgo.Region(tableRegion, renderer.Table())),
	)}, nil
}

type booking struct {
	Code  string       `json:"code"`
	Times []date.Value `json:"times"`
	Note  string       `json:"note,omitempty"`
}

func BookingCapabilities(mux *http.ServeMux, app *antgo.App) (Scenario, error) {
	clock, err := date.Local(date.Civil{Year: 2026, Month: 11, Day: 12, Hour: 9, Minute: 30})
	if err != nil {
		return Scenario{}, err
	}
	reply := state.New("cap-booking-result-model", "选择时段后提交")
	submit, err := event.NewEndpoint("/events/capabilities/booking/submit", func(_ context.Context, data form.Submit[booking]) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(reply, fmt.Sprintf("%s · %d 个时段", data.Values.Code, len(data.Values.Times))))}}, nil
	})
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(submit.Path(), app.EventHandler(submit))
	validate, err := form.NewValidator[booking]("/events/capabilities/booking/validate", func(_ context.Context, data form.Validation[booking]) ([]string, error) {
		if data.Values.Code == "RESERVED" {
			return []string{"此编号已保留"}, nil
		}
		return nil, nil
	})
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(validate.Path(), app.EventHandler(validate))
	selectedPaths := state.New("cap-booking-paths-model", [][]string{{"root", "a"}, {"other", "c"}})
	paths, err := cascader.NewRenderer("/events/capabilities/booking/paths", cascader.MultipleProps[string]{
		ID: "cap-paths", Options: cascaderDemoOptions(), Bind: state.Bind(selectedPaths),
		MaxTagCount: 0, Components: selectbox.Components{Root: demoNative("section", "cascader-trigger")},
		RenderMaxTagPlaceholder: func(_ context.Context, tags []cascader.OmittedTag) (content.Node, error) {
			return content.Text(fmt.Sprintf("已折叠 %d 项", len(tags))), nil
		},
	}, cascader.RendererConfig{Version: "booking-paths@1"})
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(paths.Path(), app.EventHandler(paths))
	label := content.View(element.HTML("strong")(nil, antgo.Text("预约编号")))
	ref := form.NewRef("cap-booking", option.Some(booking{Code: "BK", Times: []date.Value{clock}}))
	makeForm := func(extended bool) templ.Component {
		fields := []form.FieldData{{Name: form.Path("code"), Value: option.Some[any]("BK-01")}}
		children := []templ.Component{
			form.Item(form.ItemProps{Name: form.Path("code"), LabelContent: label, ExtraContent: content.View(element.HTML("small")(nil, antgo.Text("填写班次对应的编号"))), Rules: []form.Rule{{Required: option.Some(true)}, {Validator: validate.Binding()}}}, form.CustomControl[string](form.CustomControlProps{ID: "cap-booking-code", Attrs: templ.Attributes{"class": "demo-native-control", "type": "text"}, GetValueFromEvent: expr.Call("upper", expr.Get(expr.Value(), expr.Literal("value"))), GetValueProps: expr.Object(map[string]expr.Expression{"value": expr.Value()})})),
			form.Item(form.ItemProps{Name: form.Path("times"), Label: "时段", HelpContent: content.View(element.HTML("strong")(templ.Attributes{"data-demo-native": "time-help"}, antgo.Text("可以添加多个时段")))}, timepicker.Multiple(timepicker.MultipleProps{MultipleProps: datepicker.MultipleProps{ID: "cap-booking-time", Now: clock, Format: "HH:mm", NeedConfirm: option.Some(true)}, Time: timepicker.TimeOptions{MinuteStep: option.Some(15)}})),
		}
		if extended {
			fields[0].Value = option.Some[any]("BK-02")
			fields[0].Warnings = []string{"已载入预约模板"}
			fields = append(fields, form.FieldData{Name: form.Path("note"), Value: option.Some[any]("预留讨论时间")})
			children = append(children, form.Item(form.ItemProps{Name: form.Path("note"), Label: "备注"}, input.New(input.Props{ID: "cap-booking-note"})))
		}
		children = append(children,
			button.New(button.Props{ID: "cap-booking-submit", HTMLType: button.Submit}, antgo.Text("提交预约")),
			button.New(button.Props{ID: "cap-booking-reset", HTMLType: button.Reset}, antgo.Text("重置预约")),
		)
		return form.New(form.Props[booking]{Ref: ref, Class: "docs-form", Layout: "vertical", Fields: fields, OnFinish: submit.Binding()}, children...)
	}
	const region = "cap-booking-region"
	load, err := event.NewEndpoint("/events/capabilities/booking/template", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(region, makeForm(true))}}, nil
	}, event.WithRegions(region))
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(load.Path(), app.EventHandler(load))
	return Scenario{ID: "capability-booking", Title: "预约编号与多个时段", Description: "编号在输入时转为大写，保留编号会触发服务端校验。选择多项时段后提交、重置或载入预约模板。", Wide: true, Content: antgo.Group(
		paths.Cascader(),
		button.New(button.Props{ID: "cap-paths-narrow", OnClick: event.Do[button.Click](state.Set(selectedPaths, [][]string{{"root", "a"}}))}, antgo.Text("保留一个路径")),
		button.New(button.Props{ID: "cap-booking-load", OnClick: load.Binding()}, antgo.Text("载入预约模板")),
		antgo.Region(region, makeForm(false)),
		input.New(input.Props{ID: "cap-booking-result", Bind: state.Bind(reply), ReadOnly: true}),
	)}, nil
}

func TransferCapabilities(mux *http.ServeMux, app *antgo.App) (Scenario, error) {
	items := []transfer.Item{
		{Key: "a", Title: "Atlas", Label: content.Text("Atlas")},
		{Key: "b", Title: "Beacon", Label: content.Text("Beacon")},
		{Key: "c", Title: "Relay", Label: content.Text("Relay")},
	}
	targets := state.New("cap-transfer-targets", []string{"c"})
	r, err := transfer.NewRenderer("/events/capabilities/transfer", transfer.Props[string]{ID: "cap-transfer", DataSource: items, BindTargetKeys: state.Bind(targets), ShowSearch: true, Pagination: transfer.PaginationConfig{PageSize: option.Some(1.0)}}, transfer.RendererConfig[string]{
		Version: "transfer@1",
		Footer: func(_ context.Context, info transfer.ListInfo[string]) (content.Node, error) {
			return content.Text(fmt.Sprintf("第 %.0f 页 · 筛选 %q · %d 项", info.Current, info.FilterValue, len(info.FilteredItems))), nil
		},
		SelectAllLabels: func(_ context.Context, _ transfer.ListInfo[string], info transfer.SelectAllInfo) (content.Node, error) {
			return content.Text(fmt.Sprintf("%d 项已选 / %d 项", info.SelectedCount, info.TotalCount)), nil
		},
	})
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(r.Path(), app.EventHandler(r))
	list, err := transfer.NewRenderer("/events/capabilities/transfer/list", transfer.Props[string]{ID: "cap-transfer-list", DataSource: items, BindTargetKeys: state.Bind(targets), ShowSearch: true}, transfer.RendererConfig[string]{
		Version: "list@1",
		ListRender: func(_ context.Context, info transfer.ListInfo[string]) (content.Node, error) {
			parts := []templ.Component{}
			for _, item := range info.FilteredItems {
				key := item.Key.(string)
				parts = append(parts, button.New(button.Props{ID: "cap-custom-" + string(info.Side) + "-" + key, OnClick: event.Do[button.Click](info.Select(key, true))}, antgo.Text(item.Title)))
			}
			parts = append(parts, element.HTML("output")(nil, antgo.Text(fmt.Sprintf("选择了 %d 项", len(info.SelectedKeys)))))
			return content.View(element.HTML("div")(templ.Attributes{"class": "transfer-demo-actions"}, antgo.Group(parts...))), nil
		},
	})
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(list.Path(), app.EventHandler(list))
	return Scenario{ID: "capability-transfer", Title: "实时 Go 页脚与自定义列表", Description: "翻页、搜索或选择项目时，页脚、全选标签和自定义列表会读取当前数据。窄屏可在双栏区域横向滚动。", Wide: true, Content: antgo.Group(transferViewport("cap-transfer", r.Transfer()), transferViewport("cap-transfer-list", list.Transfer()))}, nil
}

func ImageCapabilities(mux *http.ServeMux, app *antgo.App) (Scenario, error) {
	files := []string{"/fixtures/image-audit/blue120x80.svg", "/fixtures/image-audit/green80x120.svg"}
	r, err := image.NewGroupRenderer("/events/capabilities/image", image.GroupProps{ID: "cap-image", Items: image.Sources(files...), Preview: image.GroupPreview{
		Preview: image.Preview{
			ImageRender: func(info image.RenderInfo) content.Node {
				return content.View(element.HTML("figure")(nil, antgo.Group(info.Origin.Component(), element.HTML("figcaption")(templ.Attributes{"id": "cap-image-caption"}, antgo.Text(fmt.Sprintf("插画 %d · %.0f°", info.Current+1, info.Transform.Rotate))))))
			},
			ActionsRender: func(info image.ActionsInfo) content.Node {
				return content.View(antgo.Group(info.Origin.Component(), element.HTML("output")(templ.Attributes{"id": "cap-image-scale"}, antgo.Text(fmt.Sprintf("%.2f×", info.Transform.Scale)))))
			},
		},
		CountRender: func(current, total float64) content.Node {
			return content.Text(fmt.Sprintf("第 %.0f 张，共 %.0f 张", current, total))
		},
	}}, image.RendererConfig{Version: "illustrations@1"})
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(r.Path(), app.EventHandler(r))
	return Scenario{ID: "capability-image", Title: "随预览变化的 Go 内容", Description: "切换图片或调整缩放、旋转，观察图注、倍率和计数。按 Escape 关闭预览。", Content: r.PreviewGroup(
		image.New(image.Props{ID: "cap-image-first", Src: files[0], Width: 120, Alt: option.Some("蓝色插画")}),
		image.New(image.Props{ID: "cap-image-second", Src: files[1], Width: 80, Alt: option.Some("绿色插画")}),
	)}, nil
}

func PopupCapabilities() Scenario {
	modalOpen, drawerOpen := state.New("cap-overlay-modal-open", false), state.New("cap-overlay-drawer-open", false)
	notices := notification.NewRef("cap-overlay-notices")
	const hostID = "cap-popup-host"
	controls := func(id, label string, action event.Action) templ.Component {
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](action)}, antgo.Text(label))
	}
	return Scenario{ID: "capability-popups", Title: "局部主题与统一弹层容器", Description: "Select、Tooltip、Modal、Drawer 和 Notification 使用同一作用域，空结果由 ConfigProvider 提供。", Wide: true, Content: antgo.Group(
		element.HTML("div")(templ.Attributes{"id": hostID}, nil),
		config.Provider(config.Props{ID: "cap-popup-theme", PopupContainer: hostID, Virtual: option.Some(false), RenderEmpty: map[string]content.Node{"Select": content.Text("这个范围没有选项")}, Theme: &theme.Config{Hashed: option.Some(false), ZeroRuntime: option.Some(true), Token: theme.Token{"colorPrimary": "#7053c2"}}},
			button.Styles(), selectbox.Styles(), tooltip.Styles(), modal.Styles(), drawer.Styles(), notification.Styles(),
			controls("cap-popup-runtime", "启用运行时主题样式", config.SetTheme("cap-popup-theme", theme.Config{Hashed: option.Some(true), ZeroRuntime: option.Some(false), Token: theme.Token{"colorPrimary": "#26765e"}})),
			selectbox.New(selectbox.Props[string]{ID: "cap-overlay-select", Placeholder: "查看空选项"}),
			tooltip.New(tooltip.Props{ID: "cap-overlay-tooltip", Title: content.Text("此提示使用局部主题")}, antgo.Text("查看提示")),
			controls("cap-overlay-open-modal", "打开对话框", state.Set(modalOpen, true)),
			modal.New(modal.Props{ID: "cap-overlay-modal", Title: content.Text("对话框"), Bind: state.Bind(modalOpen), OnCancel: event.Do[event.DOMEvent](state.Set(modalOpen, false))}, antgo.Text("在指定容器中显示")),
			controls("cap-overlay-open-drawer", "打开抽屉", state.Set(drawerOpen, true)),
			drawer.New(drawer.Props{ID: "cap-overlay-drawer", Title: content.Text("抽屉"), Bind: state.Bind(drawerOpen), OnClose: event.Do[drawer.Close](state.Set(drawerOpen, false))}, antgo.Text("在指定容器中显示")),
			notification.NewHolder(notification.HolderProps{Ref: notices}),
			controls("cap-popup-notify", "显示通知", notices.Open(notification.Args{Title: content.Text("处理完成"), Description: content.Text("此通知使用局部主题")})),
		),
	)}
}

func DateCapabilities(mux *http.ServeMux, app *antgo.App) (Scenario, error) {
	now, err := date.Date(2026, 11, 12)
	if err != nil {
		return Scenario{}, err
	}
	display := expr.Call("concat", expr.Literal("11 月 "), expr.String(expr.Get(expr.Get(expr.Value(), expr.Literal("civil")), expr.Literal("day"))), expr.Literal(" 日"))
	r, err := datepicker.NewRenderer("/events/capabilities/date", datepicker.Props{
		ID: "cap-custom-date", Now: now, DefaultValue: now, Format: []any{display, "YYYY-MM-DD"},
		Components: datepicker.Components{
			Input:  demoNative("input", "custom-date-input"),
			Panels: map[datepicker.PanelMode]element.Renderer{datepicker.Date: demoNative("section", "date-panel"), datepicker.Month: demoNative("section", "month-panel")},
		},
		Presets: []datepicker.Preset{{Label: content.Text("下一天"), Value: datepicker.PresetDays(1)}},
	}, datepicker.RendererConfig{Version: "calendar@1"})
	if err != nil {
		return Scenario{}, err
	}
	mux.Handle(r.Path(), app.EventHandler(r))
	return Scenario{ID: "capability-date", Title: "自定义日期输入、面板与预设", Description: "日期通过函数格式展示。打开日期或月份面板、选择下一天，或用预设填入起止日期。", Content: antgo.Group(
		r.DatePicker(),
		datepicker.Range(datepicker.RangeProps{ID: "cap-date-range", Now: now, Format: "YYYY-MM-DD", Presets: []datepicker.RangePreset{{Label: content.Text("未来三天"), Value: [2]any{datepicker.PresetDays(1), datepicker.PresetDays(3)}}}}),
	)}, nil
}
