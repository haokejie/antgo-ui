package demos

import (
	"context"
	"fmt"
	"net/http"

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

const TableVirtualExample = `ref := table.NewRef("virtual-reports")
table.New(table.Props[Report]{
    Ref: ref, RowKey: "key", DataSource: reports, Columns: columns,
    Virtual: true, Pagination: false,
    Scroll: &table.ScrollConfig{X: 1040, Y: 320},
})
ref.ScrollToRow(table.ScrollToOptions{Key: "report-2501", Align: table.ScrollStart})
// Virtual 使用原 VirtualTable 的 div/flex BodyGrid 与虚拟滚动条，不裁剪 tbody 行。
// 静态 DataIndex 直接在浏览器切换窗口；含 Go OnCell/Render 的窗口使用显式 NewRenderer。
// Scroll.X/Y 提供数值尺寸，行高从实际 token、size 和已挂载行测量取得。`

func TableVirtualScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	frame := func(children ...templ.Component) templ.Component {
		return element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "820px", "min-width": "0"}}, children...)
	}
	local := func(id, label string, actions ...event.Action) templ.Component {
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](actions...)}, antgo.Text(label))
	}
	dataRef := table.NewRef("table-virtual-data-table")
	selectionResult := state.New("table-virtual-data-result", "可选择项目，也可定位到远处的记录")
	changed, err := event.NewEndpoint[table.SelectionChange[string]]("/events/table-virtual/data/change", func(_ context.Context, e table.SelectionChange[string]) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(selectionResult, fmt.Sprintf("已选择 %d 项 · %s", len(e.SelectedRowKeys), e.Info.Type)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(changed.Path(), app.EventHandler(changed))
	dataColumns := tableSummaryColumns()
	for i, width := range []int{120, 160, 300, 300, 120} {
		dataColumns[i].Width = width
		dataColumns[i].Sorter, dataColumns[i].Filters, dataColumns[i].OnFilter = expr.Expression{}, nil, expr.Expression{}
	}
	dataColumns[0].Fixed, dataColumns[4].Fixed = table.FixStart, table.FixEnd
	data := table.Props[tableSummaryRecord]{Ref: dataRef, RowKey: "key", DataSource: tableStickyRecords(3000), Columns: dataColumns, Virtual: true, Pagination: false, Bordered: true, Size: config.Small, Scroll: &table.ScrollConfig{X: 1040, Y: 320}, Style: semantic.Style{"width": "100%", "max-width": "800px"}, RowSelection: table.Selection[string]{ColumnWidth: 40, Fixed: table.FixStart, Bind: state.Bind(state.New("table-virtual-data-keys", []string{})), OnChange: changed.Binding()}}
	dataContent := frame(datepickerNormalColumn(table.New(data), local("table-virtual-data-far", "定位项目 2501", dataRef.ScrollToRow(table.ScrollToOptions{Key: "s2501", Align: table.ScrollStart})), local("table-virtual-data-top", "回到首项", dataRef.ScrollTo(0)), input.New(input.Props{ID: "table-virtual-data-result", Bind: state.Bind(selectionResult), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "虚拟表格选择结果"}, Style: semantic.Style{"width": "100%"}})))
	mergedRows := tableStickyRecords(600)
	for i := range mergedRows {
		mergedRows[i].Department = fmt.Sprintf("批次 %03d", i/7+1)
	}
	mergedColumns := []table.Column[tableSummaryRecord]{
		{Key: "department", DataIndex: "department", Title: content.Text("批次"), Width: 90, Fixed: table.FixStart, OnCell: func(_ context.Context, _ tableSummaryRecord, index int) (table.CellProps, error) {
			span := 0
			if index%7 == 0 {
				span = 7
				if remaining := len(mergedRows) - index; remaining < span {
					span = remaining
				}
			}
			return table.CellProps{RowSpan: option.Some(span), Class: "table-virtual-batch", Attrs: templ.Attributes{"data-batch-index": fmt.Sprint(index / 7)}}, nil
		}},
		{Key: "name", DataIndex: "name", Title: content.Text("项目"), Width: 180, OnCell: func(_ context.Context, _ tableSummaryRecord, index int) (table.CellProps, error) {
			if index%13 == 4 {
				return table.CellProps{ColSpan: option.Some(2)}, nil
			}
			return table.CellProps{}, nil
		}},
		{Key: "income", DataIndex: "income", Title: content.Text("收入"), Width: 160, Align: "right", OnCell: func(_ context.Context, _ tableSummaryRecord, index int) (table.CellProps, error) {
			if index%13 == 4 {
				return table.CellProps{ColSpan: option.Some(0)}, nil
			}
			return table.CellProps{}, nil
		}},
	}
	mergedColumns = []table.Column[tableSummaryRecord]{
		mergedColumns[0],
		{Key: "project", Title: content.Text("项目明细"), Children: mergedColumns[1:]},
	}
	merged, err := table.NewRenderer("/queries/table-virtual/merged/render", table.Props[tableSummaryRecord]{ID: "table-virtual-merged-table", RowKey: "key", DataSource: mergedRows, Columns: mergedColumns, Virtual: true, Pagination: false, Bordered: true, Size: config.Small, Scroll: &table.ScrollConfig{X: 430, Y: 300}}, table.RendererConfig[tableSummaryRecord]{Version: "table-virtual-merged-v1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(merged.Path(), app.EventHandler(merged))
	contentRef := table.NewRef("table-virtual-content-table")
	contentRows := tableStickyRecords(300)
	contentRows[0], contentRows[1] = contentRows[1], contentRows[0]
	contentColumns := []table.Column[tableSummaryRecord]{
		{Key: "name", DataIndex: "name", Title: content.Text("项目"), Width: 120},
		{Key: "income", DataIndex: "income", Title: content.Text("收入"), Width: 120, Align: "right", Sorter: tableSummaryColumns()[2].Sorter},
		{Key: "note", Title: content.Text("核对备注"), Width: 412, Render: func(ctx context.Context, _ value.Value, row tableSummaryRecord, index int) (content.Node, error) {
			id := table.ContentRole(ctx).Owner + "-note-" + row.Key
			return content.View(input.New(input.Props{ID: id, Key: key.String(id), Bind: state.Bind(state.New(id+"-model", row.Name+" 核对")), Attrs: templ.Attributes{"aria-label": "虚拟备注 " + row.Key, "data-virtual-render-index": fmt.Sprint(index)}, Style: semantic.Style{"width": "240px", "max-width": "100%"}})), nil
		}},
	}
	p := table.Props[tableSummaryRecord]{Ref: contentRef, Key: key.String(contentRef.ID()), RowKey: "key", DataSource: contentRows, Columns: contentColumns, Virtual: true, Pagination: false, Bordered: true, Size: config.Small, Scroll: &table.ScrollConfig{X: 700, Y: 320}, Expandable: table.Expandable[tableSummaryRecord, string]{ExpandedRowRender: func(_ context.Context, row tableSummaryRecord, _, _ int, _ bool) (content.Node, error) {
		return content.View(element.New("div", element.Props{Style: semantic.Style{"min-height": "112px", "padding": "16px"}}, antgo.Text(row.Name+" 的核对说明：该项目按合同节点收款，支出包含设计、研发与交付成本。展开内容使用自然高度，继续滚动可查看后续记录。"))), nil
	}}, Summary: func(_ context.Context, rows []tableSummaryRecord) (table.Summary, error) {
		return table.Summary{Fixed: table.SummaryBottom, Rows: []table.SummaryRow{{Key: key.String("count"), Cells: []table.SummaryCell{{Index: 0, ColSpan: option.Some(4), Content: content.Text(fmt.Sprintf("本页共 %d 项，备注按可见记录提供", len(rows)))}}}}}, nil
	}}
	renderer, err := table.NewRenderer("/queries/table-virtual/content/render", p, table.RendererConfig[tableSummaryRecord]{Version: "table-virtual-content-v1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	body := func(revision string) templ.Component {
		return datepickerNormalColumn(element.New("span", element.Props{ID: "table-virtual-content-revision"}, antgo.Text("内容版本："+revision)), renderer.Table(), local("table-virtual-content-far", "定位项目 201", contentRef.ScrollToRow(table.ScrollToOptions{Key: "s201", Align: table.ScrollStart})))
	}
	actions := []templ.Component{}
	for _, name := range []string{"refresh", "remove"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/table-virtual/content/"+name, func(context.Context, button.Click) (event.Result, error) {
			view := body("1")
			if name == "remove" {
				view = element.New("span", element.Props{ID: "table-virtual-content-removed"}, antgo.Text("虚拟项目表已移除"))
			}
			return event.Result{Fragments: []event.Fragment{event.Replace("table-virtual-content-region", view)}}, nil
		}, event.WithRegions("table-virtual-content-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		label := "刷新项目表"
		if name == "remove" {
			label = "移除项目表"
		}
		actions = append(actions, button.New(button.Props{ID: "table-virtual-content-" + name, OnClick: endpoint.Binding()}, antgo.Text(label)))
	}
	contentChildren := append([]templ.Component{antgo.Region("table-virtual-content-region", body("0"))}, actions...)
	return []Scenario{
		{ID: "table-virtual-data", Title: "三千项记录与双向虚拟滚动", Description: "固定项目与结余列，滚动中间金额和后续记录。表格只绘制可见记录；可勾选项目，或直接定位到项目 2501 后回到首项。", Wide: true, Content: dataContent},
		{ID: "table-virtual-merged", Title: "跨可见范围的批次合并", Description: "双层表头下，每七项归为同一批次，批次列固定。部分项目横跨收入列；在表格内滑动时，跨过可见范围的合并批次继续显示。", Wide: true, Content: frame(merged.Table())},
		{ID: "table-virtual-content", Title: "可见记录的 Go 备注与自然高度详情", Description: "备注来自真实 Go Input，展开说明使用自然高度。排序或刷新项目表后继续核对草稿；也可定位到远处项目，移除表格时清理对应内容与滚动控制。", Wide: true, Content: frame(datepickerNormalColumn(contentChildren...))},
	}, nil
}
