package demos

import (
	"context"
	"fmt"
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

const TableSelectionContentExample = `selection := table.RowSelection[Member, string]{
    Selection: table.Selection[string]{Bind: state.Bind(selected)},
    RenderCell: func(ctx context.Context, checked bool, member Member, index int, origin content.Node) (content.Node, error) {
        label := "未选"
        if checked { label = "已选" }
        return content.View(element.New("span", element.Props{},
            origin.Component(), antgo.Text(label))), nil
    },
    OnCell: func(ctx context.Context, member Member, index int) (table.CellProps, error) {
        return table.CellProps{Attrs: templ.Attributes{"title": member.Name}}, nil
    },
}
renderer, err := table.NewRenderer("/queries/members/render", table.Props[Member]{
    ID: "members", RowKey: "key", DataSource: members, Columns: columns,
    RowSelection: selection,
}, table.RendererConfig[Member]{Version: "members-selection-v1"})
if err != nil { return err }
mux.Handle(renderer.Path(), app.EventHandler(renderer))
renderer.Table()
// Origin 是真实 Checkbox/Radio，仅采用一次。RenderColumnTitle 的 radio Origin 未设置。
// checked 与原选择状态同步；记录属性和 Go 内容更新继续通过显式 Renderer。`

func TableSelectionContentScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	register := func(profile string, props table.Props[tableDemoRow]) (*table.Renderer[tableDemoRow], error) {
		renderer, err := table.NewRenderer("/queries/table-selection-content/"+profile+"/render", props, table.RendererConfig[tableDemoRow]{Version: "table-selection-content-" + profile + "-v1"})
		if err != nil {
			return nil, err
		}
		mux.Handle(renderer.Path(), app.EventHandler(renderer))
		return renderer, nil
	}
	changed := func(profile string, model state.Ref[string]) (event.Binding[table.SelectionChange[string]], error) {
		endpoint, err := event.NewEndpoint[table.SelectionChange[string]]("/events/table-selection-content/"+profile+"/change", func(_ context.Context, e table.SelectionChange[string]) (event.Result, error) {
			return event.Result{Commands: []event.Command{event.Send(state.Set(model, "已选："+strings.Join(e.SelectedRowKeys, ",")))}}, nil
		})
		if err != nil {
			return event.Binding[table.SelectionChange[string]]{}, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		return endpoint.Binding(), nil
	}
	field := func(id, label string, model state.Ref[string]) templ.Component {
		return input.New(input.Props{ID: id, Bind: state.Bind(model), ReadOnly: true, Attrs: templ.Attributes{"aria-label": label}, Style: semantic.Style{"width": "100%"}})
	}
	noteResult := state.New("table-selection-content-virtual-note-result", "编辑 s01 的备注查看回包")
	noteChange, err := event.NewEndpoint[input.Change]("/events/table-selection-content/virtual/note", func(_ context.Context, e input.Change) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(noteResult, "已保存："+e.Value))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(noteChange.Path(), app.EventHandler(noteChange))
	wrap := func(note bool) func(context.Context, bool, tableDemoRow, int, content.Node) (content.Node, error) {
		return func(ctx context.Context, checked bool, row tableDemoRow, index int, origin content.Node) (content.Node, error) {
			if origin.Kind() != "view" || origin.Component() == nil {
				return content.Node{}, fmt.Errorf("table selection demo: missing native choice Origin")
			}
			text := "未选"
			if checked {
				text = "已选"
			}
			children := []templ.Component{origin.Component(), element.New("span", element.Props{Attrs: templ.Attributes{"data-choice-checked": fmt.Sprint(checked)}}, antgo.Text(text))}
			if note {
				role := table.ContentRole(ctx)
				if role.PhysicalOwner == "" {
					return content.Node{}, fmt.Errorf("table selection demo: missing physical content owner")
				}
				noteID := role.PhysicalOwner + "-note"
				props := input.Props{ID: noteID, Key: key.String(noteID), Bind: state.Bind(state.New(noteID+"-model", row.Note)), Attrs: templ.Attributes{"aria-label": "选择备注 " + row.Key}, Style: semantic.Style{"width": "140px", "min-width": "0"}}
				if row.Key == "s01" {
					props.OnChange = noteChange.Binding()
				}
				children = append(children, input.New(props))
			}
			return content.View(element.New("span", element.Props{Attrs: templ.Attributes{"data-choice-wrapper": row.Key, "data-choice-render-index": fmt.Sprint(index)}, Style: semantic.Style{"display": "inline-flex", "align-items": "center", "gap": "6px", "max-width": "100%"}}, children...)), nil
		}
	}
	checkboxResult := state.New("table-selection-content-checkbox-result", "选择项目后显示父子关联结果")
	cellResult := state.New("table-selection-content-cell-result", "点击选择单元格查看事件")
	checkboxChange, err := changed("checkbox", checkboxResult)
	if err != nil {
		return nil, err
	}
	cell, err := event.NewEndpoint[event.DOMEvent]("/events/table-selection-content/checkbox/cell", func(_ context.Context, e event.DOMEvent) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(cellResult, e.Type+" · "+e.CurrentTargetID))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(cell.Path(), app.EventHandler(cell))
	checkboxRows := []tableDemoRow{{Key: "a", Name: "平台项目", Active: true, Children: []tableDemoRow{{Key: "a1", Name: "接口开发", Active: true}, {Key: "a2", Name: "归档项目", Active: false}}}, {Key: "b", Name: "移动应用", Active: true}}
	checkboxID := "table-selection-content-checkbox-table"
	checkbox, err := register("checkbox", table.Props[tableDemoRow]{ID: checkboxID, RowKey: "key", DataSource: checkboxRows, Columns: []table.Column[tableDemoRow]{{Key: "name", DataIndex: "name", Title: content.Text("项目")}}, Pagination: false, Bordered: true, Size: config.Small, Expandable: table.Expandable[tableDemoRow, string]{DefaultExpandAllRows: true}, RowSelection: table.RowSelection[tableDemoRow, string]{Selection: table.Selection[string]{Bind: state.Bind(state.New("table-selection-content-checkbox-keys", []string{})), CheckStrictly: option.Some(false), HideSelectAll: true, ColumnWidth: 120, Disabled: expr.Call("not", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("active"))), OnChange: checkboxChange, RenderColumnTitle: func(_ context.Context, origin content.Node) (content.Node, error) {
		if origin.Kind() != "view" || origin.Component() == nil {
			return content.Node{}, fmt.Errorf("table selection demo: missing header Checkbox Origin")
		}
		return content.View(element.New("span", element.Props{Attrs: templ.Attributes{"data-choice-header": "checkbox"}}, origin.Component(), antgo.Text("选择项目"))), nil
	}}, RenderCell: wrap(false), OnCell: func(_ context.Context, row tableDemoRow, index int) (table.CellProps, error) {
		p := table.CellProps{Attrs: templ.Attributes{"id": checkboxID + "-cell-" + row.Key, "title": row.Name}, OnClick: cell.Binding()}
		if index == 0 {
			p.RowSpan = option.Some(2)
		} else if index == 1 {
			p.RowSpan = option.Some(0)
		}
		return p, nil
	}}})
	if err != nil {
		return nil, err
	}
	radioResult := state.New("table-selection-content-radio-result", "仅选择一名可用成员")
	radioChange, err := changed("radio", radioResult)
	if err != nil {
		return nil, err
	}
	radioID := "table-selection-content-radio-table"
	radio, err := register("radio", table.Props[tableDemoRow]{ID: radioID, RowKey: "key", DataSource: tableDemoRows()[:3], Columns: []table.Column[tableDemoRow]{{Key: "name", DataIndex: "name", Title: content.Text("成员")}}, Pagination: false, Bordered: true, Size: config.Small, RowSelection: table.RowSelection[tableDemoRow, string]{Selection: table.Selection[string]{Type: table.RadioSelection, Bind: state.Bind(state.New("table-selection-content-radio-keys", []string{})), ColumnWidth: 120, Disabled: expr.Call("not", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("active"))), OnChange: radioChange, RenderColumnTitle: func(_ context.Context, origin content.Node) (content.Node, error) {
		if origin.IsSet() {
			return content.Node{}, fmt.Errorf("table selection demo: radio header Origin must be unset")
		}
		return content.View(element.New("span", element.Props{Attrs: templ.Attributes{"data-choice-header": "radio"}}, antgo.Text("仅选一项"))), nil
	}}, RenderCell: wrap(false)}})
	if err != nil {
		return nil, err
	}
	virtualID := "table-selection-content-virtual-table"
	ref := table.NewRef(virtualID)
	rows := tableScrollRows()
	for i := 12; i < 240; i++ {
		rows = append(rows, tableDemoRow{Key: fmt.Sprintf("s%02d", i+1), Name: fmt.Sprintf("Member %d", i+1), Age: 20 + i, Active: true, Note: fmt.Sprintf("核对项目 %d", i+1)})
	}
	rows[0], rows[1] = rows[1], rows[0]
	columns := tableDemoColumns()[:2]
	columns[0].Title, columns[1].Title = content.Text("成员"), content.Text("年龄")
	columns[0].Width, columns[1].Width = 180, 260
	columns[1].Sorter = tableDemoDataColumns()[1].Sorter
	virtual, err := register("virtual", table.Props[tableDemoRow]{Ref: ref, Key: key.String(virtualID), RowKey: "key", DataSource: rows, Columns: columns, Virtual: true, Pagination: false, Bordered: true, Size: config.Small, Scroll: &table.ScrollConfig{X: 740, Y: 300}, RowSelection: table.RowSelection[tableDemoRow, string]{Selection: table.Selection[string]{Bind: state.Bind(state.New("table-selection-content-virtual-keys", []string{})), ColumnWidth: 300}, RenderCell: wrap(true), OnCell: func(_ context.Context, _ tableDemoRow, index int) (table.CellProps, error) {
		if index == 2 {
			return table.CellProps{RowSpan: option.Some(2)}, nil
		}
		if index == 3 {
			return table.CellProps{RowSpan: option.Some(0)}, nil
		}
		return table.CellProps{}, nil
	}}})
	if err != nil {
		return nil, err
	}
	body := func(revision string) templ.Component {
		return datepickerNormalColumn(element.New("span", element.Props{ID: "table-selection-content-virtual-revision"}, antgo.Text("内容版本："+revision)), virtual.Table(), button.New(button.Props{ID: "table-selection-content-virtual-far", OnClick: event.Do[button.Click](ref.ScrollToRow(table.ScrollToOptions{Key: "s201", Align: table.ScrollStart}))}, antgo.Text("定位 Member 201")))
	}
	actions := []templ.Component{}
	for _, name := range []string{"refresh", "remove"} {
		endpoint, err := event.NewEndpoint[button.Click]("/actions/table-selection-content/virtual/"+name, func(context.Context, button.Click) (event.Result, error) {
			view := body("1")
			if name == "remove" {
				view = element.New("span", element.Props{ID: "table-selection-content-virtual-removed"}, antgo.Text("成员选择表已移除"))
			}
			return event.Result{Fragments: []event.Fragment{event.Replace("table-selection-content-virtual-region", view)}}, nil
		}, event.WithRegions("table-selection-content-virtual-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		label := "刷新成员选择表"
		if name == "remove" {
			label = "移除成员选择表"
		}
		actions = append(actions, button.New(button.Props{ID: "table-selection-content-virtual-" + name, OnClick: endpoint.Binding()}, antgo.Text(label)))
	}
	virtualChildren := append([]templ.Component{antgo.Region("table-selection-content-virtual-region", body("0")), field("table-selection-content-virtual-note-result", "备注保存结果", noteResult)}, actions...)
	return []Scenario{
		{ID: "table-selection-content-checkbox", Title: "Go 包装、父子选择与单元格合并", Description: "选择控件保留原 Checkbox，旁边的已选文字由 Go 更新。首个选择格跨两行；禁用项目不参与父子关联。表头通过工厂显示原 Checkbox，单元格与选择回调分别显示。", Content: datepickerNormalColumn(tableNormalFrame(checkbox.Table()), field("table-selection-content-checkbox-result", "项目选择结果", checkboxResult), field("table-selection-content-cell-result", "选择单元格事件", cellResult))},
		{ID: "table-selection-content-radio", Title: "自定义单选内容与表头", Description: "每项采用一次原 Radio，并由 Go 显示当前选择状态。radio 表头没有 Checkbox，只显示业务说明；禁用成员保持不可选。", Content: datepickerNormalColumn(tableNormalFrame(radio.Table()), field("table-selection-content-radio-result", "成员选择结果", radioResult))},
		{ID: "table-selection-content-virtual", Title: "虚拟选择列中的 Go 备注", Description: "选择列中的 Checkbox、状态文字和备注使用真实 Go 内容，只为当前可见记录准备。编辑 s01 的备注可查看保存回包。排序和区域刷新保留草稿，跨行选择格沿虚拟合并规则显示。", Wide: true, Content: element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "800px", "min-width": "0"}}, datepickerNormalColumn(virtualChildren...))},
	}, nil
}
