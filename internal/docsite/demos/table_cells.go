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
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

const TableCellExample = `table.New(table.Props[Report]{
    ID: "reports", RowKey: "key", DataSource: reports, Pagination: false,
    Columns: []table.Column[Report]{
        {Key: "department", DataIndex: "department", Title: content.Text("部门"), RowScope: "rowgroup",
            OnCell: func(ctx context.Context, row Report, index int) (table.CellProps, error) {
                span := 1
                if index == 0 { span = 2 }
                if index == 1 { span = 0 }
                return table.CellProps{RowSpan: option.Some(span)}, nil
            },
        },
        {Key: "name", DataIndex: "name", Title: content.Text("项目"), RowScope: "row"},
        {Key: "internal", DataIndex: "internal", Hidden: true},
    },
    OnRow: func(ctx context.Context, row Report, index int) (table.RowProps, error) {
        return table.RowProps{Attrs: templ.Attributes{"aria-label": row.Name}}, nil
    },
})
// Column.ColSpan/RowSpan 声明表头跨度；正文合并由 OnCell 返回的跨度决定。
// 0 span 的单元格与 Hidden 列不渲染 Go 内容。动态 Go 属性/内容使用显式 NewRenderer。`

func TableCellScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	feedback := state.New("table-cells-feedback", "点击项目单元格查看行与单元格回调")
	touchFeedback := state.New("table-cells-touch-feedback", "触摸项目单元格查看 touchend 回调")
	bind := func(profile, name string) (event.Binding[event.DOMEvent], error) {
		target := feedback
		if name == "touch" {
			target = touchFeedback
		}
		endpoint, err := event.NewEndpoint[event.DOMEvent]("/events/table-cells/"+profile+"/"+name, func(_ context.Context, e event.DOMEvent) (event.Result, error) {
			return event.Result{Commands: []event.Command{event.Send(state.Set(target, name+" · "+e.Type+" · "+e.CurrentTargetID))}}, nil
		})
		if err != nil {
			return event.Binding[event.DOMEvent]{}, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		return endpoint.Binding(), nil
	}
	mergedClick, err := bind("merged", "cell")
	if err != nil {
		return nil, err
	}
	mergedTouch, err := bind("merged", "touch")
	if err != nil {
		return nil, err
	}
	headerClick, err := bind("merged", "header")
	if err != nil {
		return nil, err
	}
	result := func(id string) templ.Component {
		return input.New(input.Props{ID: id, Bind: state.Bind(feedback), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "行列回调结果"}, Style: semantic.Style{"width": "100%"}})
	}
	merged := table.Props[tableSummaryRecord]{ID: "table-cells-merged-table", RowKey: "key", DataSource: tableSummaryRecords()[:3], Pagination: false, Bordered: true, Size: config.Small, Scroll: &table.ScrollConfig{X: 400}, Columns: []table.Column[tableSummaryRecord]{
		{Key: "department", DataIndex: "department", Title: content.Text("部门"), Width: 70, RowScope: "rowgroup", OnCell: func(_ context.Context, row tableSummaryRecord, index int) (table.CellProps, error) {
			span := 1
			if index == 0 {
				span = 2
			}
			if index == 1 {
				span = 0
			}
			return table.CellProps{RowSpan: option.Some(span), Attrs: templ.Attributes{"id": "table-cells-merged-department-" + row.Key}}, nil
		}, Render: func(_ context.Context, _ value.Value, row tableSummaryRecord, index int) (content.Node, error) {
			if index == 1 {
				return content.Node{}, fmt.Errorf("table cells: covered department must not render")
			}
			return content.Text(row.Department), nil
		}},
		{Key: "name", DataIndex: "name", Title: content.Text("项目与收入"), ColSpan: option.Some(2), Width: 110, RowScope: "row", OnHeaderCell: func(context.Context, table.Column[tableSummaryRecord]) (table.CellProps, error) {
			return table.CellProps{Attrs: templ.Attributes{"id": "table-cells-merged-name-header", "title": "项目和收入共用表头"}, OnClick: headerClick}, nil
		}, OnCell: func(_ context.Context, row tableSummaryRecord, index int) (table.CellProps, error) {
			span := 1
			if index == 2 {
				span = 2
			}
			return table.CellProps{ColSpan: option.Some(span), Attrs: templ.Attributes{"id": "table-cells-merged-name-" + row.Key, "title": row.Name}, OnClick: mergedClick, Events: event.DOMEvents{{Type: event.TouchEnd, Binding: mergedTouch}}}, nil
		}},
		{Key: "income", DataIndex: "income", Title: content.Text("收入"), ColSpan: option.Some(0), Width: 90, Align: "right", OnCell: func(_ context.Context, _ tableSummaryRecord, index int) (table.CellProps, error) {
			if index == 2 {
				return table.CellProps{ColSpan: option.Some(0)}, nil
			}
			return table.CellProps{}, nil
		}, Render: func(_ context.Context, _ value.Value, row tableSummaryRecord, index int) (content.Node, error) {
			if index == 2 {
				return content.Node{}, fmt.Errorf("table cells: covered income must not render")
			}
			return content.Text(fmt.Sprint(row.Income)), nil
		}},
		{Key: "balance", DataIndex: "balance", Title: content.Text("结余"), Width: 130, Align: "right"},
		{Key: "internal", Hidden: true, Render: func(context.Context, value.Value, tableSummaryRecord, int) (content.Node, error) {
			return content.Node{}, fmt.Errorf("table cells: hidden column must not render")
		}},
	}, OnHeaderRow: func(context.Context, []table.Column[tableSummaryRecord], int) (table.RowProps, error) {
		return table.RowProps{Attrs: templ.Attributes{"id": "table-cells-merged-header-row", "aria-label": "项目收支列标题"}}, nil
	}}
	merged.DataSource[1].Department = merged.DataSource[0].Department
	fixed := table.Props[tableSummaryRecord]{ID: "table-cells-fixed-table", RowKey: "key", DataSource: tableStickyRecords(12), Pagination: false, Bordered: true, Scroll: &table.ScrollConfig{X: 900, Y: 230}, Style: semantic.Style{"width": "100%", "max-width": "800px"}, ClassNames: semantic.ClassNames{"body.row": "table-cells-semantic-row"}, Columns: []table.Column[tableSummaryRecord]{
		{Key: "department", DataIndex: "department", Title: content.Text("部门"), Width: 80, Fixed: table.FixStart, RowScope: "rowgroup", OnCell: func(_ context.Context, row tableSummaryRecord, index int) (table.CellProps, error) {
			p := table.CellProps{Attrs: templ.Attributes{"id": "table-cells-fixed-group-" + row.Key}}
			if index == 0 {
				p.RowSpan, p.ColSpan = option.Some(2), option.Some(2)
			} else if index == 1 {
				p.RowSpan = option.Some(0)
			}
			return p, nil
		}},
		{Key: "name", DataIndex: "name", Title: content.Text("项目"), Width: 100, Fixed: table.FixStart, OnCell: func(_ context.Context, _ tableSummaryRecord, index int) (table.CellProps, error) {
			if index < 2 {
				return table.CellProps{ColSpan: option.Some(0)}, nil
			}
			return table.CellProps{}, nil
		}},
		{Key: "income", DataIndex: "income", Title: content.Text("收入"), Width: 320, Align: "right"},
		{Key: "expense", DataIndex: "expense", Title: content.Text("支出"), Width: 320, Align: "right"},
		{Key: "balance", DataIndex: "balance", Title: content.Text("结余"), Width: 80, Align: "right", Fixed: table.FixEnd},
	}, RowClassName: func(_ context.Context, _ tableSummaryRecord, index, _ int) (string, error) {
		if index%2 == 0 {
			return "table-cells-even", nil
		}
		return "table-cells-odd", nil
	}, OnRow: func(_ context.Context, row tableSummaryRecord, index int) (table.RowProps, error) {
		p := table.RowProps{Attrs: templ.Attributes{"aria-label": row.Name + "收支", "data-business-index": fmt.Sprint(index)}}
		if index%2 == 0 {
			p.Style = semantic.Style{"background-color": "var(--ant-color-fill-alter)"}
		}
		return p, nil
	}}
	fixed.DataSource[0].Department = "产品项目"
	cellClick, err := bind("content", "cell")
	if err != nil {
		return nil, err
	}
	rowClick, err := bind("content", "row")
	if err != nil {
		return nil, err
	}
	expanded, err := event.NewEndpoint[table.Expand[tableDemoRow]]("/events/table-cells/content/expand", func(_ context.Context, e table.Expand[tableDemoRow]) (event.Result, error) {
		row, err := e.Row()
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Commands: []event.Command{event.Send(state.Set(feedback, fmt.Sprintf("%s · 展开=%t", row.Name, e.Expanded)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(expanded.Path(), app.EventHandler(expanded))
	columns := tableDemoColumns()
	columns[0].Title, columns[1].Title, columns[2].Title = content.Text("成员"), content.Text("年龄"), content.Text("核对备注")
	columns[0].OnCell = func(_ context.Context, row tableDemoRow, _ int) (table.CellProps, error) {
		return table.CellProps{Attrs: templ.Attributes{"id": "table-cells-content-name-" + row.Key}, OnClick: cellClick}, nil
	}
	columns[1].Sorter = tableDemoDataColumns()[1].Sorter
	columns[2].Key, columns[2].DataIndex = "note", "note"
	columns[2].Render = func(ctx context.Context, _ value.Value, row tableDemoRow, _ int) (content.Node, error) {
		id := table.ContentRole(ctx).Owner + "-note-" + row.Key
		return content.View(input.New(input.Props{ID: id, Key: key.String(id), Bind: state.Bind(state.New(id+"-model", row.Note)), Attrs: templ.Attributes{"aria-label": "成员备注 " + row.Key}, Style: semantic.Style{"width": "200px", "max-width": "100%"}})), nil
	}
	contentProps := table.Props[tableDemoRow]{ID: "table-cells-content-table", Key: key.String("table-cells-content-table"), Scroll: &table.ScrollConfig{X: "max-content"}, RowKey: "key", DataSource: tableDemoRows()[:3], Columns: columns, Pagination: false, Bordered: true, Size: config.Small, OnRow: func(_ context.Context, row tableDemoRow, index int) (table.RowProps, error) {
		return table.RowProps{Class: "table-cells-interactive-row", Attrs: templ.Attributes{"id": "table-cells-content-row-" + row.Key, "data-business-index": fmt.Sprint(index)}, OnClick: rowClick}, nil
	}, Expandable: table.Expandable[tableDemoRow, string]{ExpandRowByClick: true, OnExpand: expanded.Binding(), ExpandedRowRender: func(_ context.Context, row tableDemoRow, _, _ int, _ bool) (content.Node, error) {
		return content.Text(row.Name + " 的核对详情"), nil
	}}}
	renderer, err := table.NewRenderer("/queries/table-cells/content/render", contentProps, table.RendererConfig[tableDemoRow]{Version: "table-cells-content-v1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	body := func(revision string) templ.Component {
		return datepickerNormalColumn(element.New("span", element.Props{ID: "table-cells-content-revision"}, antgo.Text("内容版本："+revision)), tableNormalFrame(renderer.Table()))
	}
	actions := []templ.Component{}
	for _, name := range []string{"refresh", "remove"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/table-cells/content/"+name, func(context.Context, button.Click) (event.Result, error) {
			view := body("1")
			if name == "remove" {
				view = element.New("span", element.Props{ID: "table-cells-content-removed"}, antgo.Text("成员表已移除"))
			}
			return event.Result{Fragments: []event.Fragment{event.Replace("table-cells-content-region", view)}}, nil
		}, event.WithRegions("table-cells-content-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		label := "刷新成员表"
		if name == "remove" {
			label = "移除成员表"
		}
		actions = append(actions, button.New(button.Props{ID: "table-cells-content-" + name, OnClick: endpoint.Binding()}, antgo.Text(label)))
	}
	contentChildren := []templ.Component{antgo.Region("table-cells-content-region", body("0")), result("table-cells-content-feedback")}
	contentChildren = append(contentChildren, actions...)
	return []Scenario{
		{ID: "table-cells-merged", Title: "合并表头、正文与行标题", Description: "项目和收入共用表头，同部门前两行合并；第三行项目横跨收入列。RowScope 为部门和项目声明行标题，内部列隐藏。下方两个字段分别显示点击和触摸回调。", Wide: true, Content: datepickerNormalColumn(tableNormalFrame(table.New(merged)), result("table-cells-merged-feedback"), input.New(input.Props{ID: "table-cells-merged-touch-feedback", Bind: state.Bind(touchFeedback), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "触摸回调结果"}, Style: semantic.Style{"width": "100%"}}))},
		{ID: "table-cells-fixed", Title: "固定边界内的合并单元格", Description: "首两列同属起始固定边界，首块同时跨两列和两行；尾列固定结余。横向滚动浏览金额，纵向滚动查看后续项目，行类和业务属性随真实记录声明。", Wide: true, Content: tableNormalFrame(table.New(fixed))},
		{ID: "table-cells-content", Title: "真实行列事件与 Go 备注", Description: "点击成员单元格可展开核对详情，同时收到单元格、展开和行回调。备注由真实 Go Input 提供；排序与区域刷新继续恢复草稿，移除时清理表格与子控件。", Wide: true, Content: datepickerNormalColumn(contentChildren...)},
	}, nil
}
