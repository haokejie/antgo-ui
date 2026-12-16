package demos

import (
	"context"
	"fmt"
	"net/http"
	"slices"
	"strings"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

const TableSelectionExample = `selected := state.New("member-selection", []string{})
table.New(table.Props[Member]{
    ID: "members", RowKey: "key", DataSource: members, Columns: columns,
    RowSelection: table.Selection[string]{
        Type: table.RadioSelection,
        Bind: state.Bind(selected),
        GetCheckboxProps: expr.Object(map[string]expr.Expression{
            "disabled": expr.Call("not", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("active"))),
        }),
        OnSelect: selectedEndpoint.Binding(),
        OnChange: changedEndpoint.Binding(),
    },
})
// CheckboxSelection 可配 CheckStrictly:false 关联父子，以及 Selections 内置/业务菜单。
ref := table.NewRef("scrollable-members")
ref.ScrollToRow(table.ScrollToOptions{Key: "member-8", Align: table.ScrollStart, Offset: option.Some(-12.0)})
native := state.New("members-native", table.NativeElementDescriptor{})
table.Capture(ref.GetNativeElement(), native) // 将实际根描述写入明确模型；不传递 DOM 对象。`

func TableSelectionScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	feedback := func(id string, model state.Ref[string], label string) templ.Component {
		return input.New(input.Props{ID: id, Bind: state.Bind(model), ReadOnly: true, Attrs: templ.Attributes{"aria-label": label}, Style: semantic.Style{"width": "100%"}})
	}
	changeBinding := func(profile string, model state.Ref[string]) (event.Binding[table.SelectionChange[string]], error) {
		endpoint, err := event.NewEndpoint[table.SelectionChange[string]]("/events/table-selection/"+profile+"/change", func(_ context.Context, e table.SelectionChange[string]) (event.Result, error) {
			return event.Result{Commands: []event.Command{event.Send(state.Set(model, e.Info.Type+" · "+strings.Join(e.SelectedRowKeys, ",")))}}, nil
		})
		if err != nil {
			return event.Binding[table.SelectionChange[string]]{}, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		return endpoint.Binding(), nil
	}
	record := expr.Get(expr.Value(), expr.Literal("record"))
	disabled := expr.Call("not", expr.Get(record, expr.Literal("active")))
	radioFeedback := state.New("table-selection-radio-result", "选择一名可用成员")
	radioSelected := state.New("table-selection-radio-selected", "等待选择回调")
	radioChanged, err := changeBinding("radio", radioFeedback)
	if err != nil {
		return nil, err
	}
	selected, err := event.NewEndpoint[table.SelectionSelect]("/events/table-selection/radio/select", func(_ context.Context, e table.SelectionSelect) (event.Result, error) {
		var member tableDemoRow
		if err := e.Record.Decode(&member); err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(radioSelected, fmt.Sprintf("%s · %s", member.Name, e.NativeEvent.Type)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(selected.Path(), app.EventHandler(selected))
	radioColumns := tableDemoColumns()[:2]
	radioColumns[0].Title, radioColumns[1].Title = content.Text("成员"), content.Text("年龄")
	radio := table.Props[tableDemoRow]{ID: "table-selection-radio-table", RowKey: "key", DataSource: tableDemoRows()[:3], Columns: radioColumns, Pagination: false, Bordered: true, Size: config.Small, RowSelection: table.Selection[string]{Type: table.RadioSelection, Align: "center", ColumnWidth: 44, Bind: state.Bind(state.New("table-selection-radio-keys", []string{})), GetCheckboxProps: expr.Object(map[string]expr.Expression{"disabled": disabled, "name": expr.Literal("preferred-member"), "aria-label": expr.Get(record, expr.Literal("name"))}), OnSelect: selected.Binding(), OnChange: radioChanged}}
	treeKeys := state.New("table-selection-tree-keys", []string{})
	treeFeedback := state.New("table-selection-tree-result", "父子关联选择；禁用项目保持原状态")
	treeChange := state.New("table-selection-tree-change", "等待选择列表变化")
	treeChanged, err := changeBinding("tree", treeChange)
	if err != nil {
		return nil, err
	}
	custom, err := event.NewEndpoint[table.SelectionMenuSelect[string]]("/events/table-selection/tree/custom", func(_ context.Context, e table.SelectionMenuSelect[string]) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(treeKeys, []string{"a1"})), event.Send(state.Set(treeFeedback, "首个子项目 · 可选："+strings.Join(e.ChangeableRowKeys, ",")))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(custom.Path(), app.EventHandler(custom))
	treeRows := []tableDemoRow{{Key: "a", Name: "平台项目", Active: true, Children: []tableDemoRow{{Key: "a1", Name: "接口开发", Active: true}, {Key: "a2", Name: "归档项目", Active: false}}}, {Key: "b", Name: "移动应用", Active: true}, {Key: "c", Name: "已冻结项目", Active: false}}
	tree := table.Props[tableDemoRow]{ID: "table-selection-tree-table", RowKey: "key", DataSource: treeRows, Columns: []table.Column[tableDemoRow]{{Key: "name", DataIndex: "name", Title: content.Text("项目")}}, Pagination: false, Bordered: true, Size: config.Small, Expandable: table.Expandable[tableDemoRow, string]{DefaultExpandAllRows: true}, RowSelection: table.Selection[string]{CheckStrictly: option.Some(false), Bind: state.Bind(treeKeys), ColumnWidth: 64, Align: "center", GetCheckboxProps: expr.Object(map[string]expr.Expression{"disabled": disabled, "aria-label": expr.Get(record, expr.Literal("name"))}), TitleCheckboxProps: templ.Attributes{"aria-label": "选择所有可用项目", "title": "仅影响可选项目"}, Selections: []table.SelectionItem[string]{{Action: table.SelectionAll}, {Action: table.SelectionInvert}, {Action: table.SelectionNone}, {Key: "first-child", Text: content.Text("选择首个子项目"), OnSelect: custom.Binding()}}, OnChange: treeChanged}}
	ref := table.NewRef("table-selection-content-table")
	native := state.New("table-selection-native", table.NativeElementDescriptor{})
	scrollResult := state.New("table-selection-scroll-result", "滚动表格可查看回调")
	scrolled, err := event.NewEndpoint[event.DOMEvent]("/events/table-selection/content/scroll", func(_ context.Context, e event.DOMEvent) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(scrollResult, "已收到 "+e.Type+" 回调"))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(scrolled.Path(), app.EventHandler(scrolled))
	contentRows := tableScrollRows()
	slices.Reverse(contentRows)
	contentColumns := tableDemoColumns()
	contentColumns[0].Title, contentColumns[1].Title, contentColumns[2].Title = content.Text("成员"), content.Text("年龄"), content.Text("核对备注")
	contentColumns[0].Width, contentColumns[1].Width, contentColumns[2].Width = 120, 90, 340
	contentColumns[1].Sorter = tableDemoDataColumns()[1].Sorter
	contentColumns[2].Key, contentColumns[2].DataIndex = "note", "note"
	contentColumns[2].Render = func(ctx context.Context, _ value.Value, row tableDemoRow, _ int) (content.Node, error) {
		id := table.ContentRole(ctx).Owner + "-note-" + row.Key
		return content.View(input.New(input.Props{ID: id, Key: key.String(id), Bind: state.Bind(state.New(id+"-model", row.Note)), Attrs: templ.Attributes{"aria-label": "滚动备注 " + row.Key}, Style: semantic.Style{"width": "220px", "max-width": "100%"}})), nil
	}
	contentProps := table.Props[tableDemoRow]{Ref: ref, Key: key.String(ref.ID()), RowKey: "key", DataSource: contentRows, Columns: contentColumns, Pagination: false, Bordered: true, Size: config.Small, Scroll: &table.ScrollConfig{X: 610, Y: 230}, Style: semantic.Style{"width": "100%", "max-width": "700px"}, OnScroll: scrolled.Binding(), RowSelection: table.Selection[string]{Bind: state.Bind(state.New("table-selection-content-keys", []string{"s08"}))}}
	renderer, err := table.NewRenderer("/queries/table-selection/content/render", contentProps, table.RendererConfig[tableDemoRow]{Version: "table-selection-content-v1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	local := func(name, label string, actions ...event.Action) templ.Component {
		return button.New(button.Props{ID: "table-selection-content-" + name, OnClick: event.Do[button.Click](actions...)}, antgo.Text(label))
	}
	body := func(revision string) templ.Component {
		return datepickerNormalColumn(element.New("span", element.Props{ID: "table-selection-content-revision"}, antgo.Text("内容版本："+revision)), tableNormalFrame(renderer.Table()),
			local("top", "回到顶部", ref.ScrollTo(0)),
			local("key", "定位 Member 8", ref.ScrollToRow(table.ScrollToOptions{Key: "s08", Align: table.ScrollStart, Offset: option.Some(-12.0)})),
			local("index", "定位当前第 3 行", ref.ScrollToRow(table.ScrollToOptions{Index: option.Some(2), Align: table.ScrollStart, Offset: option.Some(8.0)})),
			local("capture", "读取实际表格根", table.Capture(ref.GetNativeElement(), native)))
	}
	actions := []templ.Component{}
	for _, name := range []string{"refresh", "remove"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/table-selection/content/"+name, func(context.Context, button.Click) (event.Result, error) {
			view := body("1")
			if name == "remove" {
				view = element.New("span", element.Props{ID: "table-selection-content-removed"}, antgo.Text("滚动表格已移除"))
			}
			return event.Result{Fragments: []event.Fragment{event.Replace("table-selection-content-region", view)}}, nil
		}, event.WithRegions("table-selection-content-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		label := "刷新滚动表格"
		if name == "remove" {
			label = "移除滚动表格"
		}
		actions = append(actions, button.New(button.Props{ID: "table-selection-content-" + name, OnClick: endpoint.Binding()}, antgo.Text(label)))
	}
	contentChildren := []templ.Component{antgo.Region("table-selection-content-region", body("0")), feedback("table-selection-scroll-result", scrollResult, "表格滚动回调"), input.New(input.Props{ID: "table-selection-native-id", Bind: state.Field[string](native, state.Path("id")), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "实际表格根 ID"}, Style: semantic.Style{"width": "100%"}}), input.New(input.Props{ID: "table-selection-native-component", Bind: state.Field[string](native, state.Path("component")), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "实际根组件类型"}})}
	contentChildren = append(contentChildren, actions...)
	return []Scenario{
		{ID: "table-selection-radio", Title: "单选成员与真实选择回调", Description: "选择一名成员，禁用的 Bob 不可选择。原生 radio 属性由记录声明，选择回调先于列表变更回调，两种结果分别显示在下方。", Content: datepickerNormalColumn(tableNormalFrame(table.New(radio)), feedback("table-selection-radio-selected", radioSelected, "成员选择回调"), feedback("table-selection-radio-feedback", radioFeedback, "成员单选列表"))},
		{ID: "table-selection-tree", Title: "父子关联与批量选择菜单", Description: "平台项目与可用子项关联，归档和冻结项目不可勾选。表头菜单可选择全部、反选、清空，也可通过业务菜单选择首个子项目。", Content: datepickerNormalColumn(tableNormalFrame(table.New(tree)), feedback("table-selection-tree-change", treeChange, "树表列表变更"), feedback("table-selection-tree-feedback", treeFeedback, "树表业务菜单回调"))},
		{ID: "table-selection-content", Title: "实例定位、真实根与备注恢复", Description: "按像素、行键或行序号定位表格，并读取实际根描述。选中项与 Go 备注在排序和区域刷新后继续使用；移除表格时清理滚动监听和内容。", Wide: true, Content: datepickerNormalColumn(contentChildren...)},
	}, nil
}
