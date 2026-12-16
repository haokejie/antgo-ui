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
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

const TableStickyExample = `table.New(table.Props[Report]{
    ID: "sticky-reports", RowKey: "key", DataSource: reports, Columns: columns,
    Pagination: false,
    Scroll: &table.ScrollConfig{X: 1200},
    Sticky: table.StickyConfig{
        OffsetHeader: option.Some(72.0),
        OffsetSummary: option.Some(16.0),
        OffsetScroll: option.Some(0.0),
        Container: container.Window(),
    },
    Summary: func(ctx context.Context, pageRows []Report) (table.Summary, error) {
        return table.Summary{Fixed: table.SummaryBottom, Rows: summaryRows(pageRows)}, nil
    },
})
// 局部滚动容器使用 container.Element("report-scroll")，并在容器设置 overflow:auto。
// Sticky 不要求 Scroll.Y；Header/Summary 跟随最近滚动祖先，Container 决定底部滚动条的视口。
// Go 内容随分页重算时使用 table.NewRenderer，稳定的汇总行 Key/PhysicalOwner 用于恢复模型草稿。`

func tableStickyRecords(count int) []tableSummaryRecord {
	rows := make([]tableSummaryRecord, count)
	departments := []string{"产品", "平台", "运营"}
	for i := range rows {
		income, expense := 1000+i*50, 300+i*10
		rows[i] = tableSummaryRecord{Key: fmt.Sprintf("s%02d", i+1), Name: fmt.Sprintf("项目 %02d", i+1), Department: departments[i%len(departments)], Income: income, Expense: expense, Balance: income - expense}
	}
	return rows
}

func tableStickyTotals(rows []tableSummaryRecord) table.Summary {
	income, expense, keys := 0, 0, []string{}
	for _, row := range rows {
		income += row.Income
		expense += row.Expense
		keys = append(keys, row.Key)
	}
	return table.Summary{Rows: []table.SummaryRow{{Key: key.String("totals"), Attrs: templ.Attributes{"data-sticky-summary": "totals", "data-page-keys": strings.Join(keys, ",")}, Cells: []table.SummaryCell{
		{Index: 0, Content: content.Text("本页合计")},
		{Index: 1, Content: content.Text(fmt.Sprintf("%d 项", len(rows)))},
		{Index: 2, Align: "right", Content: content.Text(fmt.Sprint(income))},
		{Index: 3, Align: "right", Content: content.Text(fmt.Sprint(expense))},
		{Index: 4, Align: "right", Content: content.Text(fmt.Sprint(income - expense))},
	}}}}
}

func TableStickyScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	frame := func(children ...templ.Component) templ.Component {
		return element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "860px", "min-width": "0"}}, children...)
	}
	base := func(id string, count int) table.Props[tableSummaryRecord] {
		columns := tableSummaryColumns()
		for i, width := range []int{100, 160, 400, 400, 140} {
			columns[i].Width = width
			columns[i].Sorter, columns[i].Filters, columns[i].OnFilter = expr.Expression{}, nil, expr.Expression{}
		}
		return table.Props[tableSummaryRecord]{ID: id, Key: key.String(id), RowKey: "key", DataSource: tableStickyRecords(count), Columns: columns, Pagination: false, Scroll: &table.ScrollConfig{X: 1200}, Bordered: true, Style: semantic.Style{"width": "100%", "max-width": "100%"}}
	}
	windowProps := base("table-sticky-window-table", 24)
	windowProps.Columns[0].Fixed, windowProps.Columns[4].Fixed = table.FixStart, table.FixEnd
	windowProps.Sticky = table.StickyConfig{OffsetHeader: option.Some(72.0), OffsetSummary: option.Some(16.0), OffsetScroll: option.Some(0.0), Container: container.Window()}
	windowProps.Summary = func(_ context.Context, rows []tableSummaryRecord) (table.Summary, error) {
		result := tableStickyTotals(rows)
		result.Fixed = table.SummaryBottom
		return result, nil
	}
	containerProps := base("table-sticky-container-table", 18)
	containerProps.Columns[0].Fixed, containerProps.Columns[4].Fixed = table.FixStart, table.FixEnd
	containerProps.Sticky = table.StickyConfig{OffsetHeader: option.Some(0.0), OffsetSummary: option.Some(8.0), OffsetScroll: option.Some(-2.0), Container: container.Element("table-sticky-scroll-container")}
	containerProps.Summary = func(_ context.Context, rows []tableSummaryRecord) (table.Summary, error) {
		result := tableStickyTotals(rows)
		result.Fixed = table.SummaryTop
		return result, nil
	}
	containerContent := element.New("div", element.Props{ID: "table-sticky-scroll-container", Style: semantic.Style{"height": "420px", "overflow": "auto", "width": "100%", "border": "1px solid var(--ant-color-border)", "border-radius": "6px"}},
		element.New("p", element.Props{Style: semantic.Style{"margin": "0", "padding": "24px 16px", "min-height": "96px"}}, antgo.Text("部门月度收支：在此面板内滚动，表头和顶部合计继续可见；页面本身保持原位置。")), table.New(containerProps))
	contentProps := base("table-sticky-content-table", 32)
	contentProps.Pagination = table.PaginationConfig{DefaultPageSize: option.Some(16.0), ShowSizeChanger: false}
	contentProps.Sticky = table.StickyConfig{OffsetHeader: option.Some(72.0), OffsetSummary: option.Some(16.0), Container: container.Window()}
	contentProps.Summary = func(_ context.Context, rows []tableSummaryRecord) (table.Summary, error) {
		result := tableStickyTotals(rows)
		result.Fixed = table.SummaryTop
		result.Rows = append(result.Rows, table.SummaryRow{Key: key.String("note"), Attrs: templ.Attributes{"data-sticky-summary": "note"}, Cells: []table.SummaryCell{{Index: 0, ColSpan: option.Some(5), Align: "center", Content: content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			role := table.ContentRole(ctx)
			if role.Part != "summary-cell" || role.PhysicalOwner == "" {
				return fmt.Errorf("table sticky: missing summary cell content role")
			}
			model := state.New(role.PhysicalOwner+"-note-model", "月度收支核对")
			return input.New(input.Props{ID: role.PhysicalOwner + "-note", Key: key.String("sticky-note"), Bind: state.Bind(model), Attrs: templ.Attributes{"aria-label": "Sticky 汇总备注"}, Style: semantic.Style{"width": "240px", "max-width": "100%"}}).Render(ctx, w)
		}))}}})
		return result, nil
	}
	renderer, err := table.NewRenderer("/queries/table-sticky/content/render", contentProps, table.RendererConfig[tableSummaryRecord]{Version: "table-sticky-content-v1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), server.EventHandler(renderer))
	body := func(revision string) templ.Component {
		return datepickerNormalColumn(element.New("span", element.Props{ID: "table-sticky-content-revision"}, antgo.Text("内容版本："+revision)), renderer.Table())
	}
	actions := []templ.Component{}
	for _, name := range []string{"refresh", "remove"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/table-sticky/content/"+name, func(context.Context, button.Click) (event.Result, error) {
			view := body("1")
			if name == "remove" {
				view = element.New("span", element.Props{ID: "table-sticky-content-removed"}, antgo.Text("收支表格已移除"))
			}
			return event.Result{Fragments: []event.Fragment{event.Replace("table-sticky-content-region", view)}}, nil
		}, event.WithRegions("table-sticky-content-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), server.EventHandler(endpoint))
		label := "刷新收支表格"
		if name == "remove" {
			label = "移除收支表格"
		}
		actions = append(actions, button.New(button.Props{ID: "table-sticky-content-" + name, OnClick: endpoint.Binding()}, antgo.Text(label)))
	}
	return []Scenario{
		{ID: "table-sticky-window", Title: "随页面滚动的表头与底部合计", Description: "向下滚动页面，表头停在站点导航下方，合计固定在底部。首尾业务列固定，拖动底部滚动条可浏览中间金额列，表头与汇总同步移动。", Wide: true, Content: frame(table.New(windowProps))},
		{ID: "table-sticky-container", Title: "局部滚动容器中的顶部合计", Description: "只滚动面板即可查看 18 项收支。表头距容器顶部为 0，顶部合计沿表头固定；底部滚动条相对容器下移 2px，偏移量保留显式零和负值。触屏可直接在表格中横向滑动。", Wide: true, Content: frame(containerContent)},
		{ID: "table-sticky-content", Title: "粘性汇总中的 Go 备注与区域更新", Description: "在顶部汇总填写核对备注后翻页，Go Renderer 重新计算本页合计并恢复草稿。区域刷新继续使用当前页和备注；移除表格时一并清理粘性滚动条及子控件。", Wide: true, Content: frame(datepickerNormalColumn(append([]templ.Component{antgo.Region("table-sticky-content-region", body("0"))}, actions...)...))},
	}, nil
}
