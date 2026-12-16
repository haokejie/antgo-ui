package demos

import (
	"context"
	"fmt"
	"io"
	"net/http"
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
)

const TableSummaryExample = `renderer, err := table.NewRenderer("/queries/reports/render", table.Props[Report]{
    ID: "reports", RowKey: "key", DataSource: reports, Columns: columns,
    Pagination: table.PaginationConfig{DefaultPageSize: option.Some(2.0)},
    Summary: func(ctx context.Context, pageRows []Report) (table.Summary, error) {
        income, expense := 0, 0
        for _, row := range pageRows { income += row.Income; expense += row.Expense }
        return table.Summary{Rows: []table.SummaryRow{{Key: key.String("totals"), Cells: []table.SummaryCell{
            {Index: 0, ColSpan: option.Some(2), Content: content.Text("本页合计")},
            {Index: 2, Align: "right", Content: content.Text(fmt.Sprint(income))},
            {Index: 3, Align: "right", Content: content.Text(fmt.Sprint(expense))},
            {Index: 4, Align: "right", Content: content.Text(fmt.Sprint(income-expense))},
        }}}}, nil
    },
}, table.RendererConfig[Report]{Version: "reports-v1"})
if err != nil { return err }
mux.Handle(renderer.Path(), app.EventHandler(renderer))
renderer.Table()
// Summary 读取排序、筛选和分页后的本页记录；固定位置用 SummaryTop / SummaryBottom。
// Cell.Index 对应最终 leaf 列索引，合并、固定列及滚动条补列由原 SummaryCell 处理。`

type tableSummaryRecord struct {
	Key        string `json:"key"`
	Name       string `json:"name"`
	Department string `json:"department"`
	Income     int    `json:"income"`
	Expense    int    `json:"expense"`
	Balance    int    `json:"balance"`
}

func tableSummaryRecords() []tableSummaryRecord {
	rows := []tableSummaryRecord{
		{Key: "a", Name: "界面设计", Department: "产品", Income: 1200, Expense: 300},
		{Key: "b", Name: "数据报表", Department: "平台", Income: 800, Expense: 150},
		{Key: "c", Name: "移动应用", Department: "产品", Income: 1500, Expense: 500},
		{Key: "d", Name: "系统维护", Department: "平台", Income: 600, Expense: 200},
		{Key: "e", Name: "资料整理", Department: "运营", Income: 900, Expense: 120},
		{Key: "f", Name: "客户支持", Department: "运营", Income: 1100, Expense: 260},
	}
	for i := range rows {
		rows[i].Balance = rows[i].Income - rows[i].Expense
	}
	return rows
}

func tableSummaryColumns() []table.Column[tableSummaryRecord] {
	income := expr.Call("subtract", expr.Get(expr.Get(expr.Value(), expr.Literal("record1")), expr.Literal("income")), expr.Get(expr.Get(expr.Value(), expr.Literal("record2")), expr.Literal("income")))
	department := expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("department")), expr.Get(expr.Value(), expr.Literal("value")))
	return []table.Column[tableSummaryRecord]{
		{Key: "name", DataIndex: "name", Title: content.Text("业务"), Width: 160},
		{Key: "department", DataIndex: "department", Title: content.Text("部门"), Width: 140, Filters: []table.Filter{{Text: "产品", Value: "产品"}, {Text: "平台", Value: "平台"}, {Text: "运营", Value: "运营"}}, OnFilter: department},
		{Key: "income", DataIndex: "income", Title: content.Text("收入"), Width: 180, Align: "right", Sorter: income},
		{Key: "expense", DataIndex: "expense", Title: content.Text("支出"), Width: 180, Align: "right"},
		{Key: "balance", DataIndex: "balance", Title: content.Text("结余"), Width: 180, Align: "right"},
	}
}

func tableSummaryTotals(rows []tableSummaryRecord) table.Summary {
	income, expense, keys := 0, 0, []string{}
	for _, row := range rows {
		income += row.Income
		expense += row.Expense
		keys = append(keys, row.Key)
	}
	return table.Summary{Rows: []table.SummaryRow{{Key: key.String("totals"), Class: "table-summary-totals", Attrs: templ.Attributes{"data-summary-kind": "totals", "data-page-keys": strings.Join(keys, ",")}, Cells: []table.SummaryCell{
		{Index: 0, ColSpan: option.Some(2), Content: content.Text(fmt.Sprintf("本页合计（%d条）", len(rows)))},
		{Index: 2, Align: "right", Content: content.Text(fmt.Sprint(income))},
		{Index: 3, Align: "right", Content: content.Text(fmt.Sprint(expense))},
		{Index: 4, Align: "right", Content: content.Text(fmt.Sprint(income - expense))},
	}}}}
}

func TableSummaryScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	register := func(profile string, p table.Props[tableSummaryRecord]) (*table.Renderer[tableSummaryRecord], error) {
		renderer, err := table.NewRenderer("/queries/table-summary/"+profile+"/render", p, table.RendererConfig[tableSummaryRecord]{Version: "table-summary-" + profile + "-v1"})
		if err != nil {
			return nil, err
		}
		mux.Handle(renderer.Path(), server.EventHandler(renderer))
		return renderer, nil
	}
	base := func(id string) table.Props[tableSummaryRecord] {
		return table.Props[tableSummaryRecord]{ID: id, Key: key.String(id), RowKey: "key", DataSource: tableSummaryRecords(), Columns: tableSummaryColumns(), Pagination: table.PaginationConfig{DefaultPageSize: option.Some(2.0), ShowSizeChanger: false}, Bordered: true, Style: semantic.Style{"width": "100%", "max-width": "100%"}}
	}
	frame := func(children ...templ.Component) templ.Component {
		return element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "860px", "min-width": "0"}}, children...)
	}
	feedback := state.New("table-summary-page-feedback", "收入与支出按本页两条记录汇总")
	changed, err := event.NewEndpoint[table.Change[tableSummaryRecord]]("/events/table-summary/page/change", func(_ context.Context, data table.Change[tableSummaryRecord]) (event.Result, error) {
		rows, err := data.Extra.Rows()
		if err != nil {
			return event.Result{}, err
		}
		var pagination table.PaginationState
		if err := data.Pagination.Decode(&pagination); err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(feedback, fmt.Sprintf("%s · 筛选后共%d条 · 第%g页", data.Extra.Action, len(rows), pagination.Current)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), server.EventHandler(changed))
	page := base("table-summary-page-table")
	page.Size = config.Small
	for i := range page.Columns {
		page.Columns[i].Width = nil
	}
	page.OnChange, page.Summary = changed.Binding(), func(_ context.Context, rows []tableSummaryRecord) (table.Summary, error) {
		return tableSummaryTotals(rows), nil
	}
	pageRenderer, err := register("page", page)
	if err != nil {
		return nil, err
	}
	pageContent := frame(datepickerNormalColumn(tableNormalFrame(pageRenderer.Table()), input.New(input.Props{ID: "table-summary-page-result", Bind: state.Bind(feedback), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "本页汇总回调"}, Style: semantic.Style{"width": "100%"}})))

	fixedTables := []templ.Component{}
	for _, position := range []string{"top", "bottom"} {
		p := base("table-summary-fixed-" + position)
		p.Pagination, p.Scroll = false, &table.ScrollConfig{X: 1000, Y: 190}
		p.Columns[0].Fixed, p.Columns[1].Fixed, p.Columns[4].Fixed = table.FixStart, table.FixStart, table.FixEnd
		for i := range p.Columns {
			p.Columns[i].Sorter, p.Columns[i].Filters = expr.Expression{}, nil
		}
		p.DataSource = append(p.DataSource, p.DataSource...)
		for i := range p.DataSource {
			p.DataSource[i].Key = fmt.Sprintf("fixed-%02d", i+1)
		}
		p.Summary = func(_ context.Context, rows []tableSummaryRecord) (table.Summary, error) {
			result := tableSummaryTotals(rows)
			result.Fixed = table.SummaryBottom
			if position == "top" {
				result.Fixed = table.SummaryTop
			}
			result.Rows[0].Cells[0].RowSpan = option.Some(2)
			result.Rows = append(result.Rows, table.SummaryRow{Key: key.String("count"), Attrs: templ.Attributes{"data-summary-kind": "count"}, Cells: []table.SummaryCell{{Index: 2, ColSpan: option.Some(3), Align: "right", Content: content.Text(fmt.Sprintf("共 %d 条业务记录", len(rows)))}}})
			return result, nil
		}
		label := "底部固定汇总"
		if position == "top" {
			label = "顶部固定汇总"
		}
		fixedTables = append(fixedTables, element.New("strong", element.Props{}, antgo.Text(label)), tableNormalFrame(table.New(p)))
	}
	contentProps := base("table-summary-content-table")
	contentProps.Size = config.Small
	for i := range contentProps.Columns {
		contentProps.Columns[i].Width = nil
	}
	contentProps.Summary = func(_ context.Context, rows []tableSummaryRecord) (table.Summary, error) {
		result := tableSummaryTotals(rows)
		result.Rows = append(result.Rows, table.SummaryRow{Key: key.String("note"), Attrs: templ.Attributes{"data-summary-kind": "note"}, Cells: []table.SummaryCell{{Index: 0, ColSpan: option.Some(5), Content: content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			role := table.ContentRole(ctx)
			if role.Part != "summary-cell" || role.PhysicalOwner == "" {
				return fmt.Errorf("table summary: missing cell content role")
			}
			model := state.New(role.PhysicalOwner+"-note-model", "本页核对备注")
			return input.New(input.Props{ID: role.PhysicalOwner + "-note", Key: key.String("summary-note"), Bind: state.Bind(model), Attrs: templ.Attributes{"aria-label": "汇总核对备注"}, Style: semantic.Style{"width": "240px", "max-width": "100%"}}).Render(ctx, w)
		}))}}})
		return result, nil
	}
	contentRenderer, err := register("content", contentProps)
	if err != nil {
		return nil, err
	}
	body := func(revision string) templ.Component {
		return datepickerNormalColumn(element.New("span", element.Props{ID: "table-summary-content-revision"}, antgo.Text("内容版本："+revision)), tableNormalFrame(contentRenderer.Table()))
	}
	actions := []templ.Component{}
	for _, name := range []string{"refresh", "remove"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/table-summary/content/"+name, func(context.Context, button.Click) (event.Result, error) {
			view := body("1")
			if name == "remove" {
				view = element.New("span", element.Props{ID: "table-summary-content-removed"}, antgo.Text("汇总表格已移除"))
			}
			return event.Result{Fragments: []event.Fragment{event.Replace("table-summary-content-region", view)}}, nil
		}, event.WithRegions("table-summary-content-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), server.EventHandler(endpoint))
		label := "刷新同身份表格"
		if name == "remove" {
			label = "移除汇总表格"
		}
		actions = append(actions, button.New(button.Props{ID: "table-summary-content-" + name, OnClick: endpoint.Binding()}, antgo.Text(label)))
	}
	return []Scenario{
		{ID: "table-summary-page", Title: "本页收入与支出合计", Description: "按收入排序、筛选部门或翻页，Summary 通过显式 Go Renderer 只汇总本页记录。OnChange 下方显示筛选后的总条数，与本页两条记录的合计分别表达。", Wide: true, Content: pageContent},
		{ID: "table-summary-fixed", Title: "固定表头下的顶部与底部汇总", Description: "两张表分别固定顶部和底部汇总；横向滚动时，汇总与表头、正文及首尾固定列保持同步。两行汇总使用原 RowSpan/ColSpan，最后一个合并单元格按原规则覆盖滚动条补列。", Wide: true, Content: frame(datepickerNormalColumn(fixedTables...))},
		{ID: "table-summary-content", Title: "汇总中的真实 Go 输入与区域更新", Description: "汇总行中的备注由真实 Go Input 和稳定模型提供。翻页或排序后重新计算本页合计，备注草稿继续使用；同身份 Region 刷新恢复当前页与草稿，移除时清理本表内容。", Wide: true, Content: frame(datepickerNormalColumn(append([]templ.Component{antgo.Region("table-summary-content-region", body("0"))}, actions...)...))},
	}, nil
}
