package demos

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/popconfirm"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"time"

	"github.com/a-h/templ"
)

const PopconfirmExample = `popconfirm.New(popconfirm.Props{
    Title: content.Text("确定删除这条记录？"),
    Description: content.Text("请确认后继续。"),
    RenderTrigger: element.HTML("button"),
    TriggerAttrs: templ.Attributes{"type": "button"},
    OnConfirm: confirmed.Binding(),
}, antgo.Text("删除"))`

func popconfirmNormal(id, label string, props popconfirm.Props) templ.Component {
	props.ID, props.RenderTrigger = id, element.HTML("button")
	props.TriggerClass = "demo-popup-trigger demo-popover-trigger"
	props.TriggerAttrs = templ.Attributes{"type": "button"}
	return popconfirm.New(props, antgo.Text(label))
}

func PopconfirmScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	confirmed, err := event.NewEndpoint[popconfirm.Confirm]("/events/popconfirm/demo-confirm", func(ctx context.Context, _ popconfirm.Confirm) (event.Result, error) {
		timer := time.NewTimer(350 * time.Millisecond)
		defer timer.Stop()
		select {
		case <-ctx.Done():
			return event.Result{}, ctx.Err()
		case <-timer.C:
			return event.Result{Commands: []event.Command{message.Success("操作已确认")}}, nil
		}
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(confirmed.Path(), app.EventHandler(confirmed))
	opened := state.New("popconfirm-demo-open", false)
	return []Scenario{
		{ID: "popconfirm-basic", Title: "基本确认", Description: "点击触发器，再选择确认或取消。", Content: popconfirmNormal("popconfirm-normal-basic", "删除记录", popconfirm.Props{Title: content.Text("确定删除这条记录？"), Description: content.Text("请确认后继续。"), OnConfirm: event.Do[popconfirm.Confirm](message.Success("已确认删除"))})},
		{ID: "popconfirm-custom", Title: "自定义文案", Description: "可调整按钮文案、危险样式和图标。", Content: popconfirmNormal("popconfirm-normal-custom", "清空内容", popconfirm.Props{Title: content.Text("清空当前内容？"), Icon: content.Null(), OkText: content.Text("清空"), CancelText: content.Text("保留"), OkButtonProps: &button.Props{Danger: true}})},
		{ID: "popconfirm-only", Title: "仅确认按钮", Description: "不显示取消按钮；点击外部或按 Escape 也可以关闭。", Content: popconfirmNormal("popconfirm-normal-only", "了解详情", popconfirm.Props{Title: content.Text("请阅读操作说明"), Description: content.Text("确认后关闭提示。"), ShowCancel: option.Some(false), OkText: content.Text("知道了")})},
		{ID: "popconfirm-disabled", Title: "禁用触发", Description: "禁用时，点击触发器不会打开确认浮层。", Content: popconfirmNormal("popconfirm-normal-disabled", "当前不可操作", popconfirm.Props{Title: content.Text("不会触发此确认"), Disabled: option.Some(true)})},
		{ID: "popconfirm-async", Title: "异步确认与 Go 内容", Description: "确认时等待真实 Go 请求完成，并显示加载状态。取消后重开保留输入草稿。", Content: popconfirmNormal("popconfirm-normal-async", "提交备注", popconfirm.Props{Title: content.Text("确认提交备注？"), Description: content.View(input.New(input.Props{ID: "popconfirm-normal-input", DefaultValue: option.Some("可编辑的 Go 内容"), Style: semantic.Style{"width": "180px"}, Attrs: templ.Attributes{"aria-label": "确认备注"}})), OnConfirm: confirmed.Binding()})},
		{ID: "popconfirm-model", Title: "模型控制", Description: "外部按钮与确认触发器共享同一个布尔模型。", Content: antgo.Group(button.New(button.Props{ID: "popconfirm-normal-open", OnClick: event.Do[button.Click](state.Set(opened, true))}, antgo.Text("外部打开")), popconfirmNormal("popconfirm-normal-model", "模型确认", popconfirm.Props{Title: content.Text("确认模型中的操作？"), Bind: state.Bind(opened)}))},
	}, nil
}
