package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"

	"github.com/a-h/templ"
)

const PaginationExample = `current := state.New("current-page", 1.0)
pageSize := state.New("page-size", 10.0)
pagination.New(pagination.Props{
    Total: 240,
    Bind: state.Bind(current),
    PageSizeBind: state.Bind(pageSize),
    ShowSizeChanger: true,
    ShowQuickJumper: true,
})`

const PaginationRendererExample = `renderer, err := pagination.NewRenderer("/queries/orders/pages",
    pagination.Props{Ref: pagination.NewRef("orders-pages"), Total: 240},
    pagination.RendererConfig{
        Version: "orders-v1",
        ShowTotal: func(ctx context.Context, info pagination.TotalInfo) (content.Node, error) {
            return content.Text(fmt.Sprintf("共 %g 条", info.Total)), nil
        },
    })
// 检查 err 后注册查询并渲染组件。
mux.Handle(renderer.Path(), app.EventHandler(renderer))
renderer.Pagination()`

func PaginationScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	current := state.New("pagination-demo-current", 3.0)
	pageSize := state.New("pagination-demo-size", 20.0)
	renderer, err := pagination.NewRenderer("/queries/pagination/demo", pagination.Props{Ref: pagination.NewRef("pagination-normal-renderer"), Total: 95, ShowSizeChanger: false, Responsive: true, Style: semantic.Style{"flex-wrap": "wrap", "row-gap": "12px", "width": "100%"}}, pagination.RendererConfig{
		Version: "pagination-demo-v1",
		ShowTotal: func(_ context.Context, info pagination.TotalInfo) (content.Node, error) {
			return content.View(element.New("span", element.Props{Style: semantic.Style{"display": "inline-flex", "align-items": "center", "gap": "8px"}}, antgo.Text(fmt.Sprintf("%g–%g / %g", info.Range[0], info.Range[1], info.Total)), input.New(input.Props{ID: "pagination-normal-note", DefaultValue: option.Some("分页备注"), Style: semantic.Style{"width": "112px"}, Attrs: templ.Attributes{"aria-label": "分页备注"}}))), nil
		},
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	callbacks := func(name string) (event.Binding[pagination.Change], error) {
		endpoint, err := event.NewEndpoint[pagination.Change]("/events/pagination/custom/"+name, func(context.Context, pagination.Change) (event.Result, error) { return event.Result{}, nil })
		if err != nil {
			return event.Binding[pagination.Change]{}, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		return endpoint.Binding(), nil
	}
	sizeChange, err := callbacks("size")
	if err != nil {
		return nil, err
	}
	change, err := callbacks("page")
	if err != nil {
		return nil, err
	}
	customSize := state.New("pagination-size-choice", 10.0)
	custom := pagination.Props{ID: "pages-custom", Total: 96, DefaultCurrent: option.Some(8.0), PageSizeBind: state.Bind(customSize), ShowSizeChanger: true, PageSizeOptions: []any{10, "25", 50}, OnShowSizeChange: sizeChange, OnChange: change,
		Components: pagination.Components{SizeChanger: func(info pagination.SizeChangerInfo) templ.Component {
			return element.New("div", element.Props{Style: semantic.Style{"display": "inline-flex", "align-items": "center", "gap": "8px", "flex-wrap": "wrap"}},
				nativePageSize(info), button.New(button.Props{ID: "pages-quick-size", Disabled: option.Some(info.Disabled), OnClick: event.Do[button.Click](info.OnChange(50))}, antgo.Text("切换到 50 条")), element.New("span", element.Props{Style: semantic.Style{"white-space": "nowrap"}}, antgo.Text("每页 "), info.ValueText(), antgo.Text(" 条")))
		}}}
	locked := pagination.Props{ID: "pages-locked", Total: 96, Disabled: true, ShowSizeChanger: true, Components: pagination.Components{SizeChanger: nativePageSize}}
	return []Scenario{
		{ID: "pagination-basic", Title: "基本分页", Description: "使用页码、前一页和后一页切换当前页。", Content: pagination.New(pagination.Props{ID: "pagination-normal-basic", Total: 50})},
		{ID: "pagination-size", Wide: true, Title: "替换每页条数控件", Description: "通过原生选择框、快捷按钮或外部模型调整页大小。页数减少时，超出范围的当前页会自动修正。第二组展示禁用状态。", Content: datepickerNormalColumn(
			pagination.New(custom), button.New(button.Props{ID: "pages-reset-size", Style: semantic.Style{"align-self": "flex-start"}, OnClick: event.Do[button.Click](state.Set(customSize, 10.0))}, antgo.Text("恢复每页 10 条")), pagination.New(locked))},
		{ID: "pagination-more", Wide: true, Title: "更多页码与快速跳转", Description: "省略号可跨页跳转，输入页码后按 Enter；尺寸选择器使用真实 Select。", Content: pagination.New(pagination.Props{ID: "pagination-normal-more", Total: 500, DefaultCurrent: option.Some(6.0), ShowQuickJumper: true, ShowSizeChanger: true, Responsive: true})},
		{ID: "pagination-model", Wide: true, Title: "页码与尺寸模型", Description: "页码与每页条数分别绑定模型，外部按钮可以同时恢复它们。", Content: antgo.Group(button.New(button.Props{ID: "pagination-normal-reset", OnClick: event.Do[button.Click](state.Set(current, 3.0), state.Set(pageSize, 20.0))}, antgo.Text("恢复第 3 页，每页 20 条")), pagination.New(pagination.Props{ID: "pagination-normal-model", Total: 240, Bind: state.Bind(current), PageSizeBind: state.Bind(pageSize), ShowSizeChanger: true}))},
		{ID: "pagination-responsive", Wide: true, Title: "响应式尺寸", Description: "未指定尺寸时根据视口切换紧凑显示。", Content: pagination.New(pagination.Props{ID: "pagination-normal-responsive", Total: 600, Responsive: true, ShowLessItems: true})},
		{ID: "pagination-simple", Title: "简洁与只读模式", Description: "简洁模式直接输入页码；只读模式显示当前页和总页数。", Content: antgo.Group(pagination.New(pagination.Props{ID: "pagination-normal-simple", Total: 85, Simple: true, ShowSizeChanger: false}), pagination.New(pagination.Props{ID: "pagination-normal-readonly", Total: 85, Simple: pagination.SimpleConfig{ReadOnly: option.Some(true)}, ShowSizeChanger: false}))},
		{ID: "pagination-renderer", Title: "Go 内容与服务端查询", Description: "翻页后重新执行已注册的 Go 内容来源，保留输入草稿；查询完成后更新总数说明。", Content: renderer.Pagination()},
	}, nil
}
