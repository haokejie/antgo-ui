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
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"net/http"

	"github.com/a-h/templ"
)

func tableAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	e, err := event.NewEndpoint[T]("/events/table/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(e.Path(), app.EventHandler(e))
	return e.Binding(), nil
}

func tableAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string) (table.Props[tableDemoRow], error) {
	p := table.Props[tableDemoRow]{Ref: table.NewRef(id), Key: key.String(id), RowKey: "key", Class: id + "-root", RootClass: id + "-owner", DataSource: tableDemoRows(), Columns: tableDemoColumns(), Style: semantic.Style{"width": "640px", "max-width": "100%"}}
	changed, err := event.NewEndpoint[table.Change[tableDemoRow]]("/events/table/"+profile+"/"+id+"/change", func(_ context.Context, data table.Change[tableDemoRow]) (event.Result, error) {
		rows, err := data.Extra.Rows()
		if err != nil {
			return event.Result{}, err
		}
		if profile == "tree" && (len(rows) != 3 || len(rows[0].Children) != 2 || len(rows[0].Children[1].Children) != 1) {
			return event.Result{}, fmt.Errorf("table audit: typed tree record lost children")
		}
		return event.Result{}, nil
	})
	if err != nil {
		return p, err
	}
	mux.Handle(changed.Path(), app.EventHandler(changed))
	p.OnChange = changed.Binding()
	return p, nil
}

func tableAuditExpandEndpoint(mux *http.ServeMux, app *antgo.App, profile, id string) (event.Binding[table.Expand[tableDemoRow]], error) {
	e, err := event.NewEndpoint[table.Expand[tableDemoRow]]("/events/table/"+profile+"/"+id+"/expand", func(_ context.Context, data table.Expand[tableDemoRow]) (event.Result, error) {
		row, err := data.Row()
		if err != nil {
			return event.Result{}, err
		}
		if row.Key == "" {
			return event.Result{}, fmt.Errorf("table audit: expanded record has no key")
		}
		return event.Result{}, nil
	})
	if err != nil {
		return event.Binding[table.Expand[tableDemoRow]]{}, err
	}
	mux.Handle(e.Path(), app.EventHandler(e))
	return e.Binding(), nil
}

func TableAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	var scenes []Scenario
	for _, profile := range []string{"basic", "data", "selection", "content-region", "scroll", "expand", "force-render", "tree", "cell-update"} {
		id := "tb-" + profile
		p, err := tableAuditProps(mux, app, profile, id)
		if err != nil {
			return nil, err
		}
		provider := config.Props{ID: id + "-provider", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "table-audit"}}}
		children := []templ.Component{button.New(button.Props{ID: id + "-outside"}, antgo.Text("Outside table"))}
		switch profile {
		case "cell-update":
			valueAt := func(record string) expr.Expression {
				return expr.Get(expr.Get(expr.Value(), expr.Literal(record)), expr.Literal("age"))
			}
			p.Pagination, p.DataSource, p.Columns = false, p.DataSource[:3], tableDemoDataColumns()[:2]
			p.Columns[0].ShouldCellUpdate = expr.Call("not", expr.Call("equal", valueAt("record"), valueAt("prevRecord")))
			p.Columns[0].Render = func(_ context.Context, _ value.Value, row tableDemoRow, index int) (content.Node, error) {
				return content.Text(fmt.Sprintf("%s #%d", row.Name, index)), nil
			}
			renderer, err := table.NewRenderer("/actions/table/cell-update/render", p, table.RendererConfig[tableDemoRow]{Version: "table-cell-update@1"})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			region := "table-cell-update-region"
			changed := func(delta int) templ.Component {
				rows := tableDemoRows()[:2]
				rows[0].Age += delta
				rows[0].Name = fmt.Sprintf("Alice %d", delta)
				rows[0].Team = fmt.Sprintf("Team %d", delta)
				columns := tableDemoColumns()
				columns[0].Render = p.Columns[0].Render
				columns[0].ShouldCellUpdate = expr.Call("greater", expr.Call("subtract", valueAt("record"), valueAt("prevRecord")), expr.Literal(1))
				columns[2].ShouldCellUpdate = expr.Literal(false)
				return table.New(table.Props[tableDemoRow]{ID: "tb-cell-revision", Key: key.String("tb-cell-revision"), DataSource: rows, Columns: columns, Pagination: false})
			}
			children = append(children, renderer.Table(), antgo.Region(region, changed(0)))
			for _, delta := range []int{1, 2} {
				update, err := event.NewEndpoint[button.Click](fmt.Sprintf("/actions/table/cell-update/step-%d", delta), func(context.Context, button.Click) (event.Result, error) {
					return event.Result{Fragments: []event.Fragment{event.Replace(region, changed(delta))}}, nil
				}, event.WithRegions(region))
				if err != nil {
					return nil, err
				}
				mux.Handle(update.Path(), app.EventHandler(update))
				children = append(children, button.New(button.Props{ID: fmt.Sprintf("tb-cell-step-%d", delta), OnClick: update.Binding()}, antgo.Text(fmt.Sprintf("更新记录 %d", delta))))
			}
		case "basic":
			p.Pagination, p.Bordered, p.DataSource = false, true, p.DataSource[:3]
			p.Columns = []table.Column[tableDemoRow]{{Key: "name", DataIndex: "name", Title: content.Text("Name")}, {Key: "details", Title: content.Text("Details"), Children: p.Columns[1:]}}
			p.ClassNames, p.Styles = semantic.ClassNames{"body.cell": "local-cell"}, semantic.Styles{"header.cell": {"color": "rgb(30, 60, 90)"}}
			provider.Table = &config.TableConfig{Config: semantic.Config{Class: "provider-table", Style: semantic.Style{"letter-spacing": "0.15px"}, ClassNames: semantic.ClassNames{"header": "provider-header", "body.cell": "provider-cell", "pagination": "provider-pagination"}}}
			empty, err := tableAuditProps(mux, app, profile, id+"-empty")
			if err != nil {
				return nil, err
			}
			empty.Pagination, empty.DataSource, empty.Size = false, []tableDemoRow{}, config.Small
			children = append(children, table.New(p), table.New(empty))
		case "data":
			p.Columns = tableDemoDataColumns()
			p.Columns = append(p.Columns, table.Column[tableDemoRow]{Key: "active", DataIndex: "active", Title: content.Text("Active"), Filters: []table.Filter{{Text: "Enabled", Value: true}, {Text: "Disabled", Value: false}}, OnFilter: expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("active")), expr.Get(expr.Value(), expr.Literal("value")))})
			pageChanged, err := tableAuditEndpoint[pagination.Change](mux, app, profile, id+"/page")
			if err != nil {
				return nil, err
			}
			p.Pagination = table.PaginationConfig{Bind: state.Bind(state.New(id+"-current", 1.0)), PageSizeBind: state.Bind(state.New(id+"-page-size", 2.0)), Total: option.Some(6.0), ShowSizeChanger: false, OnChange: pageChanged}
			controlled, err := tableAuditProps(mux, app, profile, id+"-controlled")
			if err != nil {
				return nil, err
			}
			controlled.Columns, controlled.Pagination = tableDemoDataColumns(), false
			controlled.Columns[1].SortOrder = option.Some(table.Ascend)
			children = append(children, table.New(p), table.New(controlled))
		case "selection":
			selected, err := tableAuditEndpoint[table.SelectionChange[string]](mux, app, profile, id+"/select")
			if err != nil {
				return nil, err
			}
			p.Pagination = table.PaginationConfig{DefaultPageSize: option.Some(2.0), ShowSizeChanger: false}
			p.RowSelection = table.Selection[string]{Bind: state.Bind(state.New(id+"-keys", []string{"a"})), PreserveSelectedRowKeys: true, Disabled: expr.Call("not", expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("active"))), OnChange: selected}
			children = append(children, table.New(p))
		case "scroll":
			p.DataSource, p.Columns, p.Pagination = tableScrollRows(), tableScrollColumns(), false
			p.Scroll = &table.ScrollConfig{X: 1000, Y: 220}
			children = append(children, table.New(p))
		case "expand", "force-render":
			expanded, err := tableAuditExpandEndpoint(mux, app, profile, id)
			if err != nil {
				return nil, err
			}
			expandedKeys, err := tableAuditEndpoint[table.ExpandedRowsChange[string]](mux, app, profile, id+"/expanded")
			if err != nil {
				return nil, err
			}
			changed, err := tableAuditEndpoint[input.Change](mux, app, profile, id+"/detail")
			if err != nil {
				return nil, err
			}
			p.DataSource, p.Pagination = p.DataSource[:3], false
			p.Expandable = table.Expandable[tableDemoRow, string]{Bind: state.Bind(state.New(id+"-expanded-keys", []string{"a"})), ExpandRowByClick: true, ForceRender: profile == "force-render", RowExpandable: expr.Get(expr.Get(expr.Value(), expr.Literal("record")), expr.Literal("active")), OnExpand: expanded, OnExpandedRowsChange: expandedKeys, ExpandedRowRender: func(ctx context.Context, row tableDemoRow, _, _ int, _ bool) (content.Node, error) {
				return tableExpandedInput(ctx, row, changed)
			}}
			regionID := "table-" + profile + "-audit-region"
			renderer, err := table.NewRenderer("/actions/table/"+profile+"/render", p, table.RendererConfig[tableDemoRow]{Version: "table-" + profile + "-audit@1"})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			body := func(revision string) templ.Component {
				return datepickerNormalColumn(element.New("span", element.Props{ID: id + "-revision"}, antgo.Text(revision)), renderer.Table())
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/table/"+profile+"/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(regionID, body("1"))}}, nil
			}, event.WithRegions(regionID))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			children = append(children, button.New(button.Props{ID: id + "-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Region")), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region(regionID, body("0"))))
		case "tree":
			expanded, err := tableAuditExpandEndpoint(mux, app, profile, id)
			if err != nil {
				return nil, err
			}
			expandedKeys, err := tableAuditEndpoint[table.ExpandedRowsChange[string]](mux, app, profile, id+"/expanded")
			if err != nil {
				return nil, err
			}
			p.DataSource = tableTreeRows()
			p.Pagination = table.PaginationConfig{DefaultPageSize: option.Some(2.0), ShowSizeChanger: false}
			p.Expandable = table.Expandable[tableDemoRow, string]{DefaultExpandedRowKeys: option.Some([]string{"a"}), OnExpand: expanded, OnExpandedRowsChange: expandedKeys}
			children = append(children, table.New(p))
		case "content-region":
			inputChanged, err := tableAuditEndpoint[input.Change](mux, app, profile, id+"/input")
			if err != nil {
				return nil, err
			}
			p.Pagination = table.PaginationConfig{DefaultPageSize: option.Some(2.0), ShowSizeChanger: false}
			p.Columns = append(p.Columns[:2], table.Column[tableDemoRow]{Key: "note", DataIndex: "note", Title: content.Text("Go note"), Render: func(ctx context.Context, v value.Value, row tableDemoRow, _ int) (content.Node, error) {
				var text string
				if err := v.Decode(&text); err != nil {
					return content.Node{}, err
				}
				id := table.ContentRole(ctx).Owner + "-note-" + row.Key
				return content.View(input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some(text), OnChange: inputChanged, Attrs: templ.Attributes{"aria-label": "Note " + row.Key, "data-table-note": row.Key}, Size: "small", Style: semantic.Style{"width": "120px", "max-width": "100%", "min-width": "0"}})), nil
			}})
			p.Title, p.Footer = tableDemoTitle, tableDemoFooter
			renderer, err := table.NewRenderer("/actions/table/content-region/render", p, table.RendererConfig[tableDemoRow]{Version: "table-audit@1"})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			body := func(revision string) templ.Component {
				return datepickerNormalColumn(element.New("span", element.Props{ID: id + "-revision"}, antgo.Text(revision)), renderer.Table())
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/table/content-region/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("table-audit-region", body("1"))}}, nil
			}, event.WithRegions("table-audit-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/table/content-region/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("table-audit-region", element.New("span", element.Props{ID: id + "-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("table-audit-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: id + "-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Region")), button.New(button.Props{ID: id + "-remove", OnClick: remove.Binding()}, antgo.Text("Remove Region")), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region("table-audit-region", body("0"))))
		}
		host := element.New("div", element.Props{ID: "table-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "16px", "width": "800px", "max-width": "100%", "min-width": "0"}}, children...)
		scenes = append(scenes, Scenario{ID: "table-" + profile + "-demo", Title: profile, Description: "Native Table " + profile + " audit", Wide: true, Content: config.Provider(provider, host)})
	}
	return scenes, nil
}
