package demos

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strconv"
	"strings"

	"github.com/a-h/templ"
)

const TableFiltersExample = `columns := []table.Column[Member]{
    {Key: "team", DataIndex: "team", Title: content.Text("团队"),
     Filters: []table.Filter{{Text: "Platform", Value: "platform"}, {Text: "Product", Value: "product"}},
     FilterMode: table.FilterTree, FilterSearch: true,
     OnFilter: expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("team")), expr.Get(expr.Value(), expr.Literal("value"))),
    },
}
// FilterMenu 支持真实子菜单；FilterMultiple=false 使用 Radio。
// FilterOnClose=false 时先改草稿，再显式确认。
// 自定义 Go 面板通过 RenderFilterDropdown 获得当前 SelectedKeys、Visible 与 FilterRef，使用 NewRenderer。
// info.Ref.SetSelectedKeys([]string{"platform"})、Confirm()、ClearFilters()、Close() 都是同一筛选状态上的动作。`

func TableFiltersScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	result := func(id string, model state.Ref[string]) templ.Component {
		return input.New(input.Props{ID: id, ReadOnly: true, Bind: state.Bind(model), Attrs: templ.Attributes{"aria-label": "筛选结果"}, Style: semantic.Style{"width": "100%"}})
	}
	changed := func(profile string, model state.Ref[string]) (event.Binding[table.Change[tableDemoRow]], error) {
		endpoint, err := event.NewEndpoint[table.Change[tableDemoRow]]("/events/table-filters/"+profile+"/change", func(_ context.Context, e table.Change[tableDemoRow]) (event.Result, error) {
			rows, err := e.Extra.Rows()
			if err != nil {
				return event.Result{}, err
			}
			names := make([]string, len(rows))
			for i, row := range rows {
				names[i] = row.Name
			}
			return event.Result{Commands: []event.Command{event.Send(state.Set(model, e.Extra.Action+"："+strings.Join(names, ",")))}}, nil
		})
		if err != nil {
			return event.Binding[table.Change[tableDemoRow]]{}, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		return endpoint.Binding(), nil
	}
	props := func(id string, change event.Binding[table.Change[tableDemoRow]]) table.Props[tableDemoRow] {
		columns := tableDemoDataColumns()
		columns = append(columns[:1], columns[2])
		columns[0].Title, columns[1].Title = content.Text("成员"), content.Text("团队")
		return table.Props[tableDemoRow]{ID: id, RowKey: "key", DataSource: tableDemoRows(), Columns: columns, OnChange: change, Pagination: false, Bordered: true, Size: config.Small}
	}
	menuResult := state.New("table-filters-menu-result-model", "默认显示 Platform 团队")
	menuChange, err := changed("menu", menuResult)
	if err != nil {
		return nil, err
	}
	menu := props("table-filters-menu-table", menuChange)
	menu.Columns[0].Filters = []table.Filter{{Text: "Alice", Value: "Alice"}, {Text: "Bob", Value: "Bob"}, {Text: "Carol", Value: "Carol"}}
	menu.Columns[0].FilterSearch = true
	menu.Columns[0].OnFilter = expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("name")), expr.Get(expr.Value(), expr.Literal("value")))
	menu.Columns[1].Filters = []table.Filter{{Text: "业务团队", Value: "teams", Children: []table.Filter{{Text: "Platform", Value: "platform"}, {Text: "Product", Value: "product"}}}}
	menu.Columns[1].FilterSearch = true
	menu.Columns[1].FilterMultiple = option.Some(false)
	menu.Columns[1].FilterOnClose = option.Some(false)
	menu.Columns[1].DefaultFilteredValue = option.Some([]any{"platform"})
	menu.Columns[1].FilterResetToDefaultFilteredValue = true

	treeResult := state.New("table-filters-tree-result-model", "勾选团队后确认")
	treeChange, err := changed("tree", treeResult)
	if err != nil {
		return nil, err
	}
	tree := props("table-filters-tree-table", treeChange)
	tree.Columns[1].FilterMode = table.FilterTree
	tree.Columns[1].FilterSearch = true
	tree.Columns[1].FilterDropdownProps = &table.FilterDropdownConfig{Props: dropdown.Props{Bind: state.Bind(state.New("table-filters-tree-open", false))}}
	tree.Columns[1].Filters = []table.Filter{{Text: "全部团队", Value: "teams", Children: []table.Filter{{Text: "Platform", Value: "platform"}, {Text: "Product", Value: "product"}}}}

	customResult := state.New("table-filters-custom-result-model", "Go 面板显示当前筛选草稿")
	customChange, err := changed("custom", customResult)
	if err != nil {
		return nil, err
	}
	custom := props("table-filters-custom-table", customChange)
	custom.Columns[1].Filters = nil
	custom.Columns[1].DefaultFilteredValue = option.Some([]any{"platform"})
	custom.Columns[1].FilterResetToDefaultFilteredValue = true
	custom.Columns[1].RenderFilterIcon = func(_ context.Context, filtered bool) (content.Node, error) {
		label := "筛选"
		if filtered {
			label = "已筛选"
		}
		return content.View(element.New("span", element.Props{Attrs: templ.Attributes{"data-filter-icon-active": strconv.FormatBool(filtered)}}, antgo.Text(label))), nil
	}
	custom.Columns[1].RenderFilterDropdown = func(_ context.Context, info table.FilterDropdownProps) (content.Node, error) {
		keys, err := info.SelectedKeys.JSON()
		if err != nil {
			return content.Node{}, err
		}
		local := func(id, label string, actions ...event.Action) templ.Component {
			return button.New(button.Props{ID: id, Size: button.Small, OnClick: event.Do[button.Click](actions...)}, antgo.Text(label))
		}
		return content.View(element.New("div", element.Props{ID: "table-filters-custom-panel", Style: semantic.Style{"padding": "12px", "width": "250px", "max-width": "100%", "display": "flex", "flex-direction": "column", "gap": "8px"}},
			element.New("span", element.Props{ID: "table-filters-custom-selected"}, antgo.Text("当前草稿："+string(keys))),
			input.New(input.Props{ID: "table-filters-custom-draft", Bind: state.Bind(state.New("table-filters-custom-note", "筛选备注")), Attrs: templ.Attributes{"aria-label": "筛选备注"}}),
			local("table-filters-custom-product", "选择 Product", info.Ref.SetSelectedKeys([]string{"product"})),
			local("table-filters-custom-confirm", "确认并保留面板", info.Ref.Confirm(table.FilterConfirmOptions{CloseDropdown: option.Some(false)})),
			local("table-filters-custom-clear", "清空并保留面板", info.Ref.ClearFilters(table.FilterResetOptions{Confirm: option.Some(true)})),
			local("table-filters-custom-close", "关闭面板", info.Ref.Close()),
		)), nil
	}
	customRenderer, err := table.NewRenderer("/queries/table-filters/custom/render", custom, table.RendererConfig[tableDemoRow]{Version: "table-filters-custom-v1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(customRenderer.Path(), app.EventHandler(customRenderer))
	return []Scenario{
		{ID: "table-filters-menu", Title: "搜索子菜单与单选确认", Description: "搜索真实子菜单中的团队，Radio 保留单选；关闭浮层不会应用草稿，确认后更新结果，重置回默认团队。", Content: datepickerNormalColumn(tableNormalFrame(table.New(menu)), result("table-filters-menu-result", menuResult))},
		{ID: "table-filters-tree", Title: "树形团队筛选", Description: "树节点使用关联勾选，搜索保留树结构并高亮匹配。确认或关闭时按原筛选流程更新成员。", Content: datepickerNormalColumn(tableNormalFrame(table.New(tree)), result("table-filters-tree-result", treeResult))},
		{ID: "table-filters-custom", Title: "Go 筛选面板与实时草稿", Description: "Go 回调读取当前草稿，确认、清空与关闭操作使用同一个 FilterRef。清空并确认后显示全部成员，保持打开的面板同步为空筛选；输入备注在面板更新时保留。", Wide: true, Content: datepickerNormalColumn(tableNormalFrame(customRenderer.Table()), result("table-filters-custom-result", customResult))},
	}, nil
}
