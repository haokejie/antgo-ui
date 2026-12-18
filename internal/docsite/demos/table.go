package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/components/table"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
	"strings"

	"github.com/a-h/templ"
)

const TableExample = `type Row struct {
    Key string ` + "`json:\"key\"`" + `
    Name string ` + "`json:\"name\"`" + `
    Age int ` + "`json:\"age\"`" + `
}
table.New(table.Props[Row]{
    Ref: table.NewRef("members"), RowKey: "key", DataSource: rows,
    Columns: []table.Column[Row]{
        {Key: "name", DataIndex: "name", Title: content.Text("姓名")},
        {Key: "age", DataIndex: "age", Title: content.Text("年龄")},
    },
    Pagination: table.PaginationConfig{DefaultPageSize: option.Some(5.0)},
})
// 动态分页/筛选中的 Go Render、Title、Footer 使用显式 NewRenderer。
// Table.OnChange 的 Pagination、Sorter 及 Filters 值保留原生动态形状。
// event.Extra.Rows() 将完整当前数据（含树形 children）解码回 []Row。`

type tableDemoRow struct {
	Key      string         `json:"key"`
	Name     string         `json:"name"`
	Age      int            `json:"age"`
	Team     string         `json:"team"`
	Active   bool           `json:"active"`
	Note     string         `json:"note"`
	Children []tableDemoRow `json:"children,omitempty"`
}

func tableDemoRows() []tableDemoRow {
	return []tableDemoRow{
		{Key: "a", Name: "Alice", Age: 32, Team: "platform", Active: true, Note: "Alpha seed"},
		{Key: "b", Name: "Bob", Age: 24, Team: "product", Active: false, Note: "Beta seed"},
		{Key: "c", Name: "Carol", Age: 36, Team: "platform", Active: true, Note: "Gamma seed"},
		{Key: "d", Name: "David", Age: 28, Team: "product", Active: true, Note: "Delta seed"},
		{Key: "e", Name: "Eve", Age: 22, Team: "platform", Active: true, Note: "Epsilon seed"},
		{Key: "f", Name: "Frank", Age: 42, Team: "product", Active: true, Note: "Zeta seed"},
	}
}

func tableDemoColumns() []table.Column[tableDemoRow] {
	return []table.Column[tableDemoRow]{
		{Key: "name", DataIndex: "name", Title: content.Text("Name")},
		{Key: "age", DataIndex: "age", Title: content.Text("Age")},
		{Key: "team", DataIndex: "team", Title: content.Text("Team")},
	}
}

func tableDemoDataColumns() []table.Column[tableDemoRow] {
	columns := tableDemoColumns()
	columns[1].Sorter = expr.Call("subtract", expr.Get(expr.Get(expr.Value(), expr.Literal("record1")), expr.Literal("age")), expr.Get(expr.Get(expr.Value(), expr.Literal("record2")), expr.Literal("age")))
	columns[2].Filters = []table.Filter{{Text: "Platform", Value: "platform"}, {Text: "Product", Value: "product"}}
	columns[2].OnFilter = expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("team")), expr.Get(expr.Value(), expr.Literal("value")))
	return columns
}

func tableNormalFrame(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, children...)
}

func tableDemoNote(ctx context.Context, value value.Value, row tableDemoRow, _ int) (content.Node, error) {
	var text string
	if err := value.Decode(&text); err != nil {
		return content.Node{}, err
	}
	id := table.ContentRole(ctx).Owner + "-note-" + row.Key
	return content.View(input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some(text), Attrs: templ.Attributes{"aria-label": "Note " + row.Key, "data-table-note": row.Key}, Size: "small", Style: semantic.Style{"width": "120px", "max-width": "100%", "min-width": "0"}})), nil
}

func tableDemoFooter(ctx context.Context, _ []tableDemoRow) (content.Node, error) {
	id := table.ContentRole(ctx).Owner + "-footer-note"
	return content.View(input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some("Footer seed"), Attrs: templ.Attributes{"aria-label": "Table footer draft"}, Size: "small", Style: semantic.Style{"width": "180px", "max-width": "100%", "min-width": "0"}})), nil
}

func tableDemoTitle(_ context.Context, rows []tableDemoRow) (content.Node, error) {
	keys := make([]string, len(rows))
	for i, row := range rows {
		keys[i] = row.Key
	}
	return content.Text("Visible: " + strings.Join(keys, ", ")), nil
}

func tableScrollRows() []tableDemoRow {
	rows := make([]tableDemoRow, 12)
	for i := range rows {
		team := "platform"
		if i%2 != 0 {
			team = "product"
		}
		rows[i] = tableDemoRow{Key: fmt.Sprintf("s%02d", i+1), Name: fmt.Sprintf("Member %d", i+1), Age: 20 + i, Team: team, Active: true, Note: fmt.Sprintf("Scrollable detail %d", i+1)}
	}
	return rows
}

func tableScrollColumns() []table.Column[tableDemoRow] {
	return []table.Column[tableDemoRow]{
		{Key: "name", DataIndex: "name", Title: content.Text("Name"), Width: 100, Fixed: table.FixStart},
		{Key: "age", DataIndex: "age", Title: content.Text("Age"), Width: 100},
		{Key: "team", DataIndex: "team", Title: content.Text("Team"), Width: 180},
		{Key: "note", DataIndex: "note", Title: content.Text("Details"), Width: 540},
		{Key: "key", DataIndex: "key", Title: content.Text("Key"), Width: 80, Fixed: table.FixEnd},
	}
}

func tableTreeRows() []tableDemoRow {
	return []tableDemoRow{
		{Key: "a", Name: "Platform", Age: 40, Team: "platform", Active: true, Note: "Platform parent", Children: []tableDemoRow{
			{Key: "a1", Name: "Platform API", Age: 14, Team: "platform", Active: true, Note: "API child"},
			{Key: "a2", Name: "Platform UI", Age: 18, Team: "platform", Active: true, Note: "UI child", Children: []tableDemoRow{{Key: "a21", Name: "UI components", Age: 7, Team: "platform", Active: true, Note: "Components grandchild"}}},
		}},
		{Key: "f", Name: "Product", Age: 42, Team: "product", Active: true, Note: "Product parent"},
		{Key: "g", Name: "Research", Age: 36, Team: "platform", Active: true, Note: "Research parent", Children: []tableDemoRow{{Key: "g1", Name: "Research tools", Age: 12, Team: "platform", Active: true, Note: "Tools child"}}},
	}
}

func tableExpandedInput(ctx context.Context, row tableDemoRow, changed event.Binding[input.Change]) (content.Node, error) {
	id := table.ContentRole(ctx).Owner + "-detail-" + row.Key
	return content.View(input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some(row.Note), OnChange: changed, Attrs: templ.Attributes{"aria-label": "Expanded " + row.Key, "data-table-detail": row.Key}, Size: "small", Style: semantic.Style{"width": "220px", "max-width": "100%", "min-width": "0"}})), nil
}

func tableAdvancedScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scroll := table.Props[tableDemoRow]{Ref: table.NewRef("table-normal-scroll"), Key: key.String("table-normal-scroll"), RowKey: "key", DataSource: tableScrollRows(), Columns: tableScrollColumns(), Pagination: false, Scroll: &table.ScrollConfig{X: 1000, Y: 220}, Style: semantic.Style{"width": "100%", "max-width": "800px"}}
	expandedResult := state.New("table-normal-expand-result", "展开：a")
	expandedChanged, err := event.NewEndpoint[table.ExpandedRowsChange[string]]("/events/table/normal/expanded", func(_ context.Context, data table.ExpandedRowsChange[string]) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(expandedResult, "展开："+strings.Join(data.ExpandedRowKeys, ", ")))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(expandedChanged.Path(), app.EventHandler(expandedChanged))
	expand := table.Props[tableDemoRow]{Ref: table.NewRef("table-normal-expand"), Key: key.String("table-normal-expand"), RowKey: "key", DataSource: tableDemoRows()[:3], Columns: tableDemoColumns(), Pagination: false, Style: semantic.Style{"width": "100%", "max-width": "100%"}, Expandable: table.Expandable[tableDemoRow, string]{Bind: state.Bind(state.New("table-normal-expanded", []string{"a"})), ExpandRowByClick: true, RowExpandable: expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("active")), OnExpandedRowsChange: expandedChanged.Binding(), ExpandedRowRender: func(ctx context.Context, row tableDemoRow, _, _ int, _ bool) (content.Node, error) {
		return tableExpandedInput(ctx, row, event.Binding[input.Change]{})
	}}}
	renderer, err := table.NewRenderer("/actions/table/normal/expand-render", expand, table.RendererConfig[tableDemoRow]{Version: "table-expand-normal@1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	body := func(revision string) templ.Component {
		return datepickerNormalColumn(element.New("span", element.Props{ID: "table-normal-expand-revision"}, antgo.Text("展开内容版本："+revision)), tableNormalFrame(renderer.Table()))
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/table/normal/expand-refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("table-normal-expand-region", body("1"))}}, nil
	}, event.WithRegions("table-normal-expand-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	expandContent := datepickerNormalColumn(button.New(button.Props{ID: "table-normal-expand-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新展开内容")), antgo.Region("table-normal-expand-region", body("0")), input.New(input.Props{ID: "table-normal-expand-result", Bind: state.Bind(expandedResult), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "Expanded row keys"}, Style: semantic.Style{"width": "100%"}}))
	treeResult := state.New("table-normal-tree-result", "树形父节点分页")
	treeChanged, err := event.NewEndpoint[table.Change[tableDemoRow]]("/events/table/normal/tree", func(_ context.Context, data table.Change[tableDemoRow]) (event.Result, error) {
		rows, err := data.Extra.Rows()
		if err != nil {
			return event.Result{}, err
		}
		text := fmt.Sprintf("%s · %d个根节点", data.Extra.Action, len(rows))
		return event.Result{Commands: []event.Command{event.Send(state.Set(treeResult, text))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(treeChanged.Path(), app.EventHandler(treeChanged))
	tree := table.Props[tableDemoRow]{Ref: table.NewRef("table-normal-tree"), Key: key.String("table-normal-tree"), RowKey: "key", DataSource: tableTreeRows(), Columns: tableDemoColumns(), Pagination: table.PaginationConfig{DefaultPageSize: option.Some(2.0), ShowSizeChanger: false}, OnChange: treeChanged.Binding(), Expandable: table.Expandable[tableDemoRow, string]{DefaultExpandedRowKeys: option.Some([]string{"a"})}, Style: semantic.Style{"width": "100%", "max-width": "100%"}}
	treeContent := datepickerNormalColumn(tableNormalFrame(table.New(tree)), input.New(input.Props{ID: "table-normal-tree-result", Bind: state.Bind(treeResult), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "Tree page summary"}, Style: semantic.Style{"width": "100%"}}))
	return []Scenario{
		{ID: "table-scroll", Title: "固定表头、首尾列与双向滚动", Description: "在表格内部横向与纵向滚动；表头保持可见，Name 与 Key 两列分别固定在起始和末尾。手机也可直接拖动表格查看中间列。", Wide: true, Content: tableNormalFrame(table.New(scroll))},
		{ID: "table-expand", Title: "展开行中的 Go 内容与草稿", Description: "点击行或展开按钮查看详情，Bob 不可展开。详情首次按需准备；收起后保留已挂载 Input，再次展开或同身份 Region 刷新可继续编辑草稿。", Wide: true, Content: expandContent},
		{ID: "table-tree", Title: "三级树数据与父节点分页", Description: "点击 Platform UI 展开第三层，收起父节点后再次展开会恢复子节点的展开状态。分页按根节点计算，children 保留原始完整记录。", Wide: true, Content: treeContent},
	}, nil
}

func TableScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	makeProps := func(name string) table.Props[tableDemoRow] {
		id := "table-normal-" + name
		return table.Props[tableDemoRow]{Ref: table.NewRef(id), Key: key.String(id), RowKey: "key", DataSource: tableDemoRows(), Columns: tableDemoColumns(), Style: semantic.Style{"width": "100%", "max-width": "100%"}}
	}
	basic := makeProps("basic")
	basic.Pagination, basic.Bordered, basic.DataSource = false, true, basic.DataSource[:3]
	basic.Columns = []table.Column[tableDemoRow]{{Key: "name", DataIndex: "name", Title: content.Text("Name")}, {Key: "details", Title: content.Text("Details"), Children: basic.Columns[1:]}}
	basic.SortDirections = []table.SortOrder{table.Descend, table.Ascend}
	basic.Columns[1].Children[0].Sorter = tableDemoDataColumns()[1].Sorter
	empty := makeProps("empty")
	empty.DataSource, empty.Pagination, empty.Size = []tableDemoRow{}, false, config.Small
	basicContent := datepickerNormalColumn(tableNormalFrame(table.New(basic)), tableNormalFrame(table.New(empty)))

	pageSizeDemo := makeProps("page-size")
	pageSizeDemo.Pagination = table.PaginationConfig{DefaultPageSize: option.Some(2.0), ShowSizeChanger: true, PageSizeOptions: []any{2, 3, 6}, Components: pagination.Components{SizeChanger: nativePageSize}}
	sortIcons := makeProps("sort-icon")
	sortIcons.Pagination = false
	sortIcons.Columns = tableDemoDataColumns()
	sortIcons.Columns[1].ShowSorterTooltip = table.SorterTooltipOptions{Target: "sorter-icon"}
	sortIcons.Columns[1].SortIcon = func(order table.SortOrder) content.Node {
		symbols := map[table.SortOrder]templ.Component{table.NoSort: icons.ColumnHeightOutlined(), table.Ascend: icons.ArrowUpOutlined(), table.Descend: icons.ArrowDownOutlined()}
		return content.View(element.New("span", element.Props{Class: "age-direction", Style: semantic.Style{"font-size": "18px", "color": "#1558a5"}}, symbols[order]))
	}
	result := state.New("table-normal-data-result", "尚未操作")
	changed, err := event.NewEndpoint[table.Change[tableDemoRow]]("/events/table/normal/data", func(_ context.Context, data table.Change[tableDemoRow]) (event.Result, error) {
		rows, err := data.Extra.Rows()
		if err != nil {
			return event.Result{}, err
		}
		var page table.PaginationState
		if err := data.Pagination.Decode(&page); err != nil {
			return event.Result{}, err
		}
		text := fmt.Sprintf("%s · %d条 · 第%g页", data.Extra.Action, len(rows), page.Current)
		return event.Result{Commands: []event.Command{event.Send(state.Set(result, text))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), app.EventHandler(changed))
	data := makeProps("data")
	data.Columns, data.OnChange = tableDemoDataColumns(), changed.Binding()
	data.Pagination = table.PaginationConfig{Bind: state.Bind(state.New("table-normal-current", 1.0)), PageSizeBind: state.Bind(state.New("table-normal-page-size", 2.0)), Total: option.Some(6.0), ShowSizeChanger: false}
	dataContent := datepickerNormalColumn(tableNormalFrame(table.New(data)), input.New(input.Props{ID: "table-normal-data-result", Bind: state.Bind(result), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "Table change summary"}, Style: semantic.Style{"width": "100%"}}))

	selectionResult := state.New("table-normal-selection-result", "已选择：a")
	selected, err := event.NewEndpoint[table.SelectionChange[string]]("/events/table/normal/selection", func(_ context.Context, data table.SelectionChange[string]) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(selectionResult, "已选择："+strings.Join(data.SelectedRowKeys, ", ")))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(selected.Path(), app.EventHandler(selected))
	selection := makeProps("selection")
	selection.Pagination = table.PaginationConfig{DefaultPageSize: option.Some(2.0), ShowSizeChanger: false}
	selection.RowSelection = table.Selection[string]{Bind: state.Bind(state.New("table-normal-selected", []string{"a"})), PreserveSelectedRowKeys: true, Disabled: expr.Call("not", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("active"))), OnChange: selected.Binding()}
	selectionContent := datepickerNormalColumn(tableNormalFrame(table.New(selection)), input.New(input.Props{ID: "table-normal-selection-result", Bind: state.Bind(selectionResult), ReadOnly: true, Variant: config.Borderless, Attrs: templ.Attributes{"aria-label": "Selected row keys"}, Style: semantic.Style{"width": "100%"}}))

	custom := makeProps("content")
	custom.Pagination = table.PaginationConfig{DefaultPageSize: option.Some(2.0), ShowSizeChanger: false}
	custom.Columns = append(custom.Columns[:2], table.Column[tableDemoRow]{Key: "note", DataIndex: "note", Title: content.Text("Go note"), Render: tableDemoNote})
	custom.Title, custom.Footer = tableDemoTitle, tableDemoFooter
	renderer, err := table.NewRenderer("/actions/table/normal/render", custom, table.RendererConfig[tableDemoRow]{Version: "table-normal@1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	body := func(revision string) templ.Component {
		return datepickerNormalColumn(element.New("span", element.Props{ID: "table-normal-revision"}, antgo.Text("内容版本："+revision)), tableNormalFrame(renderer.Table()))
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/table/normal/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("table-normal-region", body("1"))}}, nil
	}, event.WithRegions("table-normal-region"))
	if err != nil {
		return nil, err
	}
	remove, err := event.NewEndpoint[button.Click]("/actions/table/normal/remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("table-normal-region", element.New("span", element.Props{ID: "table-normal-removed"}, antgo.Text("表格已移除")))}}, nil
	}, event.WithRegions("table-normal-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	mux.Handle(remove.Path(), app.EventHandler(remove))
	contentDemo := datepickerNormalColumn(element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "table-normal-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份内容")), button.New(button.Props{ID: "table-normal-remove", OnClick: remove.Binding()}, antgo.Text("移除表格"))), antgo.Region("table-normal-region", body("0")))
	scenes := []Scenario{
		{ID: "table-basic", Title: "基础表格、分组表头与空态", Description: "使用稳定业务 key、递归列与真实 table/thead/tbody；空数据复用 Empty。默认表格保持自然布局，需要滚动时通过 Table.Scroll 明确配置。", Wide: true, Content: basicContent},
		{ID: "table-page-size", Title: "自定义分页控件", Description: "切换每页条数后，表格和底部分页器按同一份分页状态更新。", Wide: true, Content: tableNormalFrame(table.New(pageSizeDemo))},
		{ID: "table-sort-icon", Title: "自定义排序图标", Description: "点击 Age 表头或聚焦后按回车，依次切换升序、降序和原始顺序。悬停图标可查看下一步操作。", Wide: true, Content: tableNormalFrame(table.New(sortIcons))},
		{ID: "table-data", Title: "排序、筛选与模型分页", Description: "点击 Age 排序，在 Team 筛选团队；筛选会回到第一页。分页使用真实 Pagination，Go OnChange 可读取分页原始值及分页前的已排序筛选数据。筛选面板使用真实 Dropdown、Menu、Checkbox 和 Button，支持菜单键盘操作。", Wide: true, Content: dataContent},
		{ID: "table-selection", Title: "模型行选择与禁用", Description: "勾选由一份 typed key 模型管理，跨页保留选择；Bob 的勾选被禁用。表头复选框只作用于本页可选行，行与表头使用真实 Checkbox。", Wide: true, Content: selectionContent},
		{ID: "table-content", Title: "当前可见 Go 内容与 Region", Description: "Input、标题和页脚由 Go 回调生成，翻页通过显式 HTTP Renderer 准备当前页；不预跑隐藏页。明确 key 的同页 Region 刷新保留草稿，移除时释放组件。窄屏可横向滚动查看列。", Wide: true, Content: contentDemo},
	}
	advanced, err := tableAdvancedScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	return append(scenes, advanced...), nil
}
