package demos

import (
	"context"
	"fmt"
	"io"
	"net/http"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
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

const MessageExample = `button.New(button.Props{
    OnClick: event.Do[button.Click](message.Success("保存成功")),
}, antgo.Text("显示全局提示"))

// 局部 Holder 可独立配置，也支持有限 Go 内容与显式 Renderer。
feedback := message.NewRef("page-feedback")
message.NewHolder(message.HolderProps{Ref: feedback})
feedback.Loading(message.Args{
    Key: key.String("save"), Content: content.Text("正在保存…"),
    Duration: option.Some[any](0),
})
feedback.Success(message.Args{Key: key.String("save"), Content: content.Text("保存完成")})`

func messageDemoRow(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "align-items": "center", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
}

func messageDemoColumn(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
}

func messageDemoButton(id, text string, actions ...event.Action) templ.Component {
	return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](actions...)}, antgo.Text(text))
}

func messageDraft(label, initial, version string, bound bool, changed event.Binding[input.Change]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role, ok := message.ContentRole(ctx)
		if !ok || role.Part != "content" {
			return fmt.Errorf("message demo: missing actual content role")
		}
		owner := message.ContentOwner(role.Owner, role.Key)
		p := input.Props{ID: owner + "-input", Key: key.String(owner + "-input"), OnChange: changed, Attrs: templ.Attributes{"aria-label": label}, Style: semantic.Style{"width": "240px", "max-width": "100%"}}
		if bound {
			p.Bind = state.Bind(state.New(owner+"-model", initial))
		} else {
			p.DefaultValue = option.Some(initial)
		}
		children := []templ.Component{}
		if version != "" {
			children = append(children, element.New("span", element.Props{ID: owner + "-version", Attrs: templ.Attributes{"data-message-version": version}}, antgo.Text(version)))
		}
		children = append(children, input.New(p))
		return messageDemoColumn(children...).Render(ctx, w)
	})
}

func MessageScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	types := []templ.Component{}
	for _, item := range []struct {
		name, label, text string
		kind              message.Type
	}{
		{"success", "成功", "项目设置已保存", message.SuccessType},
		{"info", "信息", "有新的项目动态", message.InfoType},
		{"warning", "警告", "请检查尚未保存的修改", message.WarningType},
		{"error", "错误", "本次操作未完成，请重试", message.ErrorType},
		{"loading", "加载", "正在处理，请稍候…", message.LoadingType},
	} {
		types = append(types, messageDemoButton("message-normal-"+item.name, item.label, message.Open(message.Args{Key: key.String("normal-" + item.name), Type: item.kind, Content: content.Text(item.text), Duration: option.Some[any](0)})))
	}
	types = append(types, messageDemoButton("message-normal-global-clear", "清空全局提示", message.Destroy()))
	updates := message.NewRef("message-normal-update")
	updateKey := key.String("save")
	update := messageDemoRow(message.NewHolder(message.HolderProps{Ref: updates, Duration: option.Some[any](0)}),
		messageDemoButton("message-normal-create", "开始保存", updates.Loading(message.Args{Key: updateKey, Content: content.Text("正在保存项目…")})),
		messageDemoButton("message-normal-complete", "更新为完成", updates.Success(message.Args{Key: updateKey, Content: content.Text("项目已保存")})),
		messageDemoButton("message-normal-close", "关闭这一条", updates.Destroy(updateKey)))
	timed := message.NewRef("message-normal-timer")
	timer := messageDemoRow(message.NewHolder(message.HolderProps{Ref: timed, Top: 88, Duration: option.Some[any](1.6), PauseOnHover: option.Some(true)}),
		messageDemoButton("message-normal-timed", "显示计时提示", timed.Info(message.Args{Key: key.String("timed"), Content: content.Text("悬停可暂停自动关闭")})),
		messageDemoButton("message-normal-no-pause", "持续计时", timed.Info(message.Args{Key: key.String("no-pause"), Content: content.Text("悬停也会继续计时"), PauseOnHover: option.Some(false)})),
		messageDemoButton("message-normal-persistent", "手动关闭提示", timed.Info(message.Args{Key: key.String("persistent"), Content: content.Text("这条提示保留到手动关闭"), Duration: option.Null[any]()})),
		messageDemoButton("message-normal-timer-clear", "清空计时组", timed.Destroy()))
	stacked := message.NewRef("message-normal-stack")
	stackActions := []event.Action{}
	for i, text := range []string{"需求文档已更新", "设计稿可以查看", "开发任务已分配", "本周进度已汇总"} {
		stackActions = append(stackActions, stacked.Info(message.Args{Key: key.String(fmt.Sprintf("stack-%d", i)), Content: content.Text(text)}))
	}
	stack := messageDemoRow(message.NewHolder(message.HolderProps{Ref: stacked, Top: 88, MaxCount: option.Some(3.0), Duration: option.Some[any](false), Stack: message.StackConfig{Threshold: option.Some(2.0)}}),
		messageDemoButton("message-normal-stack-open", "加入四条提示", stackActions...),
		messageDemoButton("message-normal-stack-clear", "清空此组", stacked.Destroy()))
	goRef, rendered := message.NewRef("message-normal-content"), message.NewRef("message-normal-renderer")
	draftKey, serverKey := key.String("draft"), key.String("server")
	finite := message.HolderProps{Ref: goRef, Top: 88, Duration: option.Some[any](0), Sources: []message.Args{{Key: draftKey, Type: message.InfoType, Content: content.View(messageDraft("提示中的备注", "备注草稿", "编辑项目备注", false, event.Binding[input.Change]{}))}}}
	renderer, err := message.NewRenderer("/queries/message/normal/render", message.HolderProps{Ref: rendered, Top: 208, Duration: option.Some[any](0)}, message.RendererConfig{Version: "message-normal-renderer-v1", Render: func(_ context.Context, info message.RenderInfo) (message.Args, error) {
		var version string
		if err := info.Data.Decode(&version); err != nil {
			return message.Args{}, err
		}
		kind := message.SuccessType
		if version == "一" {
			kind = message.LoadingType
		}
		return message.Args{Type: kind, Content: content.View(messageDraft("动态提示备注", "绑定草稿", "服务端版本："+version, true, event.Binding[input.Change]{}))}, nil
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(renderer.Path(), app.EventHandler(renderer))
	body := func(revision string) templ.Component {
		return messageDemoColumn(element.New("span", element.Props{ID: "message-normal-revision"}, antgo.Text("内容版本："+revision)), message.NewHolder(finite), renderer.Holder())
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/message/normal/refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("message-normal-region", body("1"))}}, nil
	}, event.WithRegions("message-normal-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	goContent := messageDemoColumn(messageDemoRow(
		messageDemoButton("message-normal-content-open", "打开 Go 备注", goRef.OpenSource(draftKey)),
		button.New(button.Props{ID: "message-normal-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新同身份 Holder")),
		messageDemoButton("message-normal-render-first", "动态渲染第一版", renderer.Open(serverKey, "一")),
		messageDemoButton("message-normal-render-second", "更新动态内容", renderer.Open(serverKey, "二")),
		messageDemoButton("message-normal-content-clear", "关闭备注提示", goRef.Destroy(), rendered.Destroy())), antgo.Region("message-normal-region", body("0")))
	local := message.NewRef("message-normal-local")
	provider := config.Provider(config.Props{Direction: config.RTL, Message: &config.MessageConfig{Class: "message-normal-provider", Style: semantic.Style{"border": "1px solid #91caff"}, ClassNames: semantic.ClassNames{"title": "message-normal-provider-title"}, Styles: semantic.Styles{"title": {"color": "#0958d9"}}}},
		messageDemoColumn(message.NewHolder(message.HolderProps{Ref: local, PrefixCls: "demo-message", Top: 12, GetContainer: "#message-normal-container", Duration: option.Some[any](0), Styles: semantic.Styles{"root": {"border-radius": "10px"}}}),
			messageDemoRow(messageDemoButton("message-normal-local-open", "在容器内显示", local.Success(message.Args{Key: key.String("local"), Content: content.Text("此提示使用局部 RTL 与颜色配置")})), messageDemoButton("message-normal-local-clear", "关闭容器提示", local.Destroy())),
			element.New("div", element.Props{ID: "message-normal-container", Style: semantic.Style{"position": "relative", "transform": "translateZ(0)", "overflow": "hidden", "width": "100%", "height": "160px", "border": "1px dashed #d9d9d9", "border-radius": "8px"}})))
	return []Scenario{
		{ID: "message-basic", Title: "五种全局提示", Description: "成功、信息、警告、错误和加载使用各自图标。本组提示保留到手动清空；普通全局调用默认 3 秒关闭。", Content: messageDemoRow(types...)},
		{ID: "message-update", Title: "同 Key 更新与关闭", Description: "开始保存后使用相同 Key 更新为成功提示，保留同一条提示的位置；也可以单独关闭。", Content: update},
		{ID: "message-timer", Title: "自动关闭与悬停暂停", Description: "计时提示在 1.6 秒后关闭，悬停可暂停剩余时间；也可选择持续计时或禁用自动关闭。", Content: timer},
		{ID: "message-stack", Title: "数量限制与堆叠", Description: "MaxCount 为 3，加入四条时移除最早一条。超过两条后折叠，悬停展开完整内容。", Content: stack},
		{ID: "message-content", Title: "真实 Go 内容、Renderer 与 Region", Description: "提示内可编辑真实 Input。刷新同身份 Holder 保留草稿；显式 Renderer 按服务端数据更新同 Key 内容并保留绑定模型。", Content: goContent},
		{ID: "message-provider", Title: "局部 Provider、RTL 与容器", Description: "Holder 使用独立前缀并挂到下方容器；局部 Provider 提供 RTL、边框和标题颜色。", Content: provider},
	}, nil
}
