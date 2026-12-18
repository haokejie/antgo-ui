package demos

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

const ModalMethodExample = `dialogs := modal.NewRef("page-dialogs")
antgo.Group(
    modal.NewHolder(modal.HolderProps{Ref: dialogs}),
    button.New(button.Props{
        OnClick: event.Do[button.Click](dialogs.Confirm(modal.MethodProps{
            Key: key.String("save"),
            Props: modal.Props{Title: content.Text("保存修改？")},
            Content: content.Text("确认后提交到 Go 端点。"),
            OnOk: saveEndpoint.Binding(),
        })),
    }, antgo.Text("保存")),
)

// OnOk HTTP 成功后关闭；失败清除 loading 并保留弹窗。
// 根级调用也返回可组合的 event.Command。
modal.Info(modal.MethodProps{Content: content.Text("操作说明")})`

func modalMethodRow(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "align-items": "center", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
}

func modalMethodColumn(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
}

func modalMethodButton(id, text string, actions ...event.Action) templ.Component {
	p := button.Props{ID: id}
	if len(actions) > 0 {
		p.OnClick = event.Do[button.Click](actions...)
	}
	return button.New(p, antgo.Text(text))
}

func modalMethodProps(name, title, text string) modal.MethodProps {
	return modal.MethodProps{Key: key.String(name), Props: modal.Props{Title: content.Text(title), Attrs: templ.Attributes{"data-modal-method": name}, OkButtonProps: &button.Props{ID: name + "-ok"}, CancelButtonProps: &button.Props{ID: name + "-cancel"}}, Content: content.Text(text)}
}

func modalMethodDraft(owner, label, initial, version string, bound bool, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		_, role, ok := modal.ContentRole(ctx)
		if !ok || role != "body" {
			return fmt.Errorf("modal method demo: missing actual body role")
		}
		p := input.Props{ID: owner + "-draft", Key: key.String(owner + "-draft"), Attrs: templ.Attributes{"aria-label": label}, Style: semantic.Style{"width": "240px", "max-width": "100%"}}
		if bound {
			p.Bind = state.Bind(state.New(owner+"-model", initial))
		} else {
			p.DefaultValue = option.Some(initial)
		}
		nodes := []templ.Component{element.New("span", element.Props{Attrs: templ.Attributes{"data-modal-method-version": version}}, antgo.Text(version)), input.New(p)}
		return modalMethodColumn(append(nodes, children...)...).Render(ctx, w)
	})
}

func ModalMethodScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	types := []templ.Component{}
	for _, item := range []struct{ name, label, title, text string }{
		{"info", "信息", "操作说明", "此窗口来自根级 Modal.Info，可点击“知道了”关闭。"},
		{"success", "成功", "保存成功", "项目设置已保存，可以继续下一步。"},
		{"error", "错误", "操作未完成", "请检查输入后重新操作。"},
		{"warning", "警告", "还有未保存内容", "离开前请确认已保存重要修改。"},
		{"confirm", "确认", "确定继续？", "确认弹窗默认同时显示取消和确定按钮。"},
	} {
		p := modalMethodProps("modal-method-normal-"+item.name, item.title, item.text)
		var action event.Action
		switch item.name {
		case "info":
			action = modal.Info(p)
		case "success":
			action = modal.Success(p)
		case "error":
			action = modal.Error(p)
		case "warning":
			action = modal.Warning(p)
		case "confirm":
			action = modal.Confirm(p)
		}
		types = append(types, modalMethodButton("modal-method-normal-open-"+item.name, item.label, action))
	}
	instances := modal.NewRef("modal-method-normal-instances")
	a := modalMethodProps("modal-method-normal-a", "第一个局部实例", "")
	a.Type = modal.InfoType
	a.Content = content.View(modalMethodColumn(antgo.Text("两个实例共享本组 Holder，可一起销毁。"), modalMethodButton("modal-method-normal-destroy-all", "销毁本组全部实例", instances.Destroy())))
	updated := modalMethodProps("modal-method-normal-b", "同 Key 已更新", "第二条已更新为成功提示；确定后可继续查看第一条。")
	updated.Type = modal.SuccessType
	updated.Props.OkButtonProps.ID, updated.Props.CancelButtonProps.ID = "modal-method-normal-b-updated-ok", "modal-method-normal-b-updated-cancel"
	b := modalMethodProps("modal-method-normal-b", "第二个局部实例", "")
	b.Type = modal.ConfirmType
	b.Content = content.View(modalMethodColumn(antgo.Text("点击下方按钮更新当前实例。"), modalMethodButton("modal-method-normal-update", "更新当前实例", instances.Update(b.Key, updated))))
	instanceView := modalMethodRow(modal.NewHolder(modal.HolderProps{Ref: instances, Sources: []modal.MethodProps{a, b}}), modalMethodButton("modal-method-normal-open-many", "打开两个局部实例", instances.OpenSource(a.Key), instances.OpenSource(b.Key)))

	feedback := modal.NewRef("modal-method-normal-http")
	succeeded, err := event.NewEndpoint[modal.MethodAction]("/events/modal-method/normal/ok", func(context.Context, modal.MethodAction) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return nil, err
	}
	failed, err := event.NewEndpoint[modal.MethodAction]("/events/modal-method/normal/reject", func(context.Context, modal.MethodAction) (event.Result, error) {
		return event.Result{}, errors.New("modal method demo: save rejected")
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(succeeded.Path(), app.EventHandler(succeeded))
	mux.Handle(failed.Path(), app.EventHandler(failed))
	httpStatus := state.New("modal-method-normal-http-status", "等待提交")
	okProps := modalMethodProps("modal-method-normal-http-ok", "提交到 Go 服务", "确定后发送真实 HTTP 请求；成功后关闭。")
	okProps.OnOk, okProps.AfterClose = succeeded.Binding(), event.Do[modal.MethodClose](state.Set(httpStatus, "提交成功，弹窗已关闭"))
	rejectProps := modalMethodProps("modal-method-normal-http-reject", "失败后继续编辑", "此示例端点返回 HTTP 500。失败后 loading 清除、弹窗保留，可取消关闭。")
	rejectProps.OnOk, rejectProps.AfterClose = failed.Binding(), event.Do[modal.MethodClose](state.Set(httpStatus, "失败弹窗已取消"))
	httpView := modalMethodColumn(modal.NewHolder(modal.HolderProps{Ref: feedback}), modalMethodRow(modalMethodButton("modal-method-normal-open-ok", "提交成功示例", feedback.Confirm(okProps)), modalMethodButton("modal-method-normal-open-reject", "提交失败示例", feedback.Confirm(rejectProps))), input.New(input.Props{ID: "modal-method-normal-http-status", Bind: state.Bind(httpStatus), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "Modal HTTP result"}, Style: semantic.Style{"width": "100%"}}))

	cancelRef := modal.NewRef("modal-method-normal-cancel")
	cancelled, err := event.NewEndpoint[modal.MethodAction]("/events/modal-method/normal/cancel", func(context.Context, modal.MethodAction) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return nil, err
	}
	mux.Handle(cancelled.Path(), app.EventHandler(cancelled))
	cancelStatus := state.New("modal-method-normal-cancel-status", "尚未关闭")
	cancelProps := modalMethodProps("modal-method-normal-cancel-dialog", "取消与退出回调", "取消按钮先等待 Go 端点，退出动画结束后执行 AfterClose。也可使用关闭按钮或 Escape。")
	cancelProps.Props.Closable, cancelProps.OnCancel, cancelProps.AfterClose = true, cancelled.Binding(), event.Do[modal.MethodClose](state.Set(cancelStatus, "AfterClose 已执行"))
	cancelView := modalMethodColumn(modal.NewHolder(modal.HolderProps{Ref: cancelRef}), modalMethodButton("modal-method-normal-open-cancel", "打开可取消实例", cancelRef.Confirm(cancelProps)), input.New(input.Props{ID: "modal-method-normal-cancel-status", Bind: state.Bind(cancelStatus), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "Modal close result"}, Style: semantic.Style{"width": "100%"}}))

	drafts := modal.NewRef("modal-method-normal-content")
	var contentBody func(string) templ.Component
	refresh, err := event.NewEndpoint[button.Click]("/actions/modal-method/normal/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("modal-method-normal-content-region", contentBody("1"))}}, nil
	}, event.WithRegions("modal-method-normal-content-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	draft := modalMethodProps("modal-method-normal-draft", "编辑 Go 备注", "")
	draft.Type = modal.ConfirmType
	draft.Content = content.View(modalMethodDraft(modal.MethodContentOwner(drafts.ID(), draft.Key), "Modal Go draft", "备注草稿", "有限 Go 内容", false,
		modalMethodButton("modal-method-normal-repeat", "同 Key 再次打开", drafts.OpenSource(draft.Key)),
		button.New(button.Props{ID: "modal-method-normal-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新 Holder Region"))))
	contentBody = func(revision string) templ.Component {
		return modalMethodColumn(element.New("span", element.Props{ID: "modal-method-normal-revision"}, antgo.Text("内容版本："+revision)), modal.NewHolder(modal.HolderProps{Ref: drafts, Sources: []modal.MethodProps{draft}}))
	}
	var renderer *modal.MethodRenderer
	renderer, err = modal.NewMethodRenderer("/queries/modal-method/normal/render", modal.HolderProps{Ref: modal.NewRef("modal-method-normal-renderer")}, modal.MethodRendererConfig{Version: "modal-method-normal-v1", Render: func(_ context.Context, info modal.MethodRenderInfo) (modal.MethodProps, error) {
		var version string
		if err := info.Data.Decode(&version); err != nil {
			return modal.MethodProps{}, err
		}
		p := modalMethodProps("modal-method-normal-server", "服务端动态内容", "")
		p.Type = modal.ConfirmType
		p.Content = content.View(modalMethodDraft(modal.MethodContentOwner("modal-method-normal-renderer", info.Key), "Modal Renderer draft", "绑定草稿", "服务端版本："+version, true, modalMethodButton("modal-method-normal-render-next", "更新服务端内容", renderer.Open(key.String("modal-method-normal-server"), "二"))))
		return p, nil
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	goView := modalMethodColumn(modalMethodRow(modalMethodButton("modal-method-normal-open-draft", "打开 Go 备注", drafts.OpenSource(draft.Key)), modalMethodButton("modal-method-normal-render-first", "服务端动态内容", renderer.Open(key.String("modal-method-normal-server"), "一"))), antgo.Region("modal-method-normal-content-region", contentBody("0")), renderer.Holder())

	local := modal.NewRef("modal-method-normal-provider")
	localProps := modalMethodProps("modal-method-normal-local", "局部 RTL 对话框", "此实例继承局部 Provider 的方向、颜色与语义样式，并在下方容器内渲染。")
	localProps.Props.PrefixCls, localProps.Props.GetContainer, localProps.Props.Width, localProps.Props.Centered = "sample-modal", "#modal-method-normal-container", "calc(100% - 24px)", option.Some(true)
	localProps.Props.Style = semantic.Style{"max-width": "340px"}
	localProps.Props.ClassNames, localProps.Props.Styles = semantic.ClassNames{"body": "modal-method-normal-body"}, semantic.Styles{"body": {"color": "#0958d9"}}
	providerView := config.Provider(config.Props{PrefixCls: "sample", Direction: config.RTL, Modal: &config.ModalConfig{WarningIcon: providerIcon("warning")}}, modalMethodColumn(modal.NewHolder(modal.HolderProps{Ref: local}), modalMethodButton("modal-method-normal-open-local", "打开局部 RTL 实例", local.Confirm(localProps)), element.New("div", element.Props{ID: "modal-method-normal-container", Style: semantic.Style{"position": "relative", "transform": "translateZ(0)", "width": "100%", "height": "360px", "border": "1px dashed #d9d9d9", "border-radius": "8px"}})))
	return []Scenario{
		{ID: "modal-method-basic", Title: "五种根级实例", Description: "Info、Success、Error、Warning 和 Confirm 使用原生图标与按钮；根级调用返回可组合的事件命令。", Content: modalMethodRow(types...)},
		{ID: "modal-method-instances", Title: "局部 Holder、多个实例与更新销毁", Description: "同一个 Holder 打开多条对话框，按 Key 更新当前声明，也可显式销毁本组全部实例。", Content: instanceView},
		{ID: "modal-method-content", Title: "真实 Go 内容、Renderer 与 Region", Description: "输入真实备注；同 Key 更新、Holder Region 刷新和服务端 Renderer 保留稳定身份的绑定草稿。", Content: goView},
		{ID: "modal-method-http", Title: "异步确认成功与失败", Description: "确认按钮等待真实 Go HTTP。成功关闭；示例失败响应保留窗口并清除 loading，便于继续处理。", Content: httpView},
		{ID: "modal-method-cancel", Title: "取消与 AfterClose", Description: "取消请求、退出动画与 AfterClose 按顺序执行。可通过结果文字观察退出回调。", Content: cancelView},
		{ID: "modal-method-provider", Title: "局部 Provider 与容器", Description: "独立前缀、RTL 和 body 语义样式沿现有 Modal 生效；实例使用真实容器与原生 focus 行为。", Wide: true, Content: providerView},
	}, nil
}
