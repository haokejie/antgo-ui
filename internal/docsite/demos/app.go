package demos

import (
	"context"
	"fmt"
	"io"
	"net/http"

	antgo "github.com/haokejie/antgo-ui"
	appui "github.com/haokejie/antgo-ui/components/app"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"

	"github.com/a-h/templ"
)

const AppExample = `surface := app.NewRef("project-app")
app.New(app.Props{Ref: surface},
    button.New(button.Props{
        OnClick: event.Do[button.Click](surface.Instance().Message.Success(message.Args{
            Content: content.Text("已保存"),
        })),
    }, antgo.Text("保存")),
)

// Go 内容和 HTTP 端点均可取得最近一层 App。
services, err := app.Current(ctx)
if err != nil { return err }
services.Notification.Info(notification.Args{Title: content.Text("项目动态")})`

func appDemoRow(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "align-items": "center", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
}
func appDemoColumn(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
}
func appDemoButton(id, text string, actions ...event.Action) templ.Component {
	p := button.Props{ID: id}
	if len(actions) > 0 {
		p.OnClick = event.Do[button.Click](actions...)
	}
	return button.New(p, antgo.Text(text))
}
func appCurrentView(build func(appui.Instance) templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		services, err := appui.Current(ctx)
		if err != nil {
			return err
		}
		return build(services).Render(ctx, w)
	})
}
func appDemoProps(ref appui.Ref) appui.Props {
	return appui.Props{Ref: ref, Message: &appui.MessageConfig{Duration: option.Some[any](0)}, Notification: &appui.NotificationConfig{Duration: option.Some[any](0), Stack: option.Some[any](false)}, Style: semantic.Style{"padding": "12px", "border": "1px solid #d9d9d9", "border-radius": "8px"}}
}
func appCurrentButtons(prefix, label string) templ.Component {
	return appCurrentView(func(services appui.Instance) templ.Component {
		attrs := templ.Attributes{"data-app-owner": services.Message.ID()}
		dialog := modalMethodProps(prefix+"-dialog", label+"对话框", "此实例来自最近一层 App 的 Modal 服务。")
		return element.New("div", element.Props{Attrs: templ.Attributes{"data-app-current-message": services.Message.ID(), "data-app-current-notification": services.Notification.ID(), "data-app-current-modal": services.Modal.ID()}}, appDemoRow(
			appDemoButton(prefix+"-show-message", "显示 Message", services.Message.Info(message.Args{Key: key.String("current"), Content: content.Text(label + "提示"), Attrs: attrs})),
			appDemoButton(prefix+"-show-notification", "显示 Notification", services.Notification.Info(notification.Args{Key: key.String("current"), Title: content.Text(label + "通知"), Description: content.Text("来自当前 App 的通知服务。"), Attrs: templ.Attributes{"data-app-owner": services.Notification.ID()}})),
			appDemoButton(prefix+"-show-modal", "显示 Modal", services.Modal.Info(dialog)),
			appDemoButton(prefix+"-clear", "清空提示与通知", services.Message.Destroy(), services.Notification.Destroy())))
	})
}
func appDraft(owner, label, initial string, children ...templ.Component) templ.Component {
	return appCurrentView(func(services appui.Instance) templ.Component {
		nodes := []templ.Component{element.New("span", element.Props{Attrs: templ.Attributes{"data-app-source-message": services.Message.ID()}}, antgo.Text("来自当前 App 的 Go 内容")), input.New(input.Props{ID: owner + "-input", Key: key.String(owner + "-input"), DefaultValue: option.Some(initial), Attrs: templ.Attributes{"aria-label": label}, Style: semantic.Style{"width": "220px", "max-width": "100%"}})}
		return appDemoColumn(append(nodes, children...)...)
	})
}
func appMessageDraft(label string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role, ok := message.ContentRole(ctx)
		if !ok || role.Part != "content" {
			return fmt.Errorf("app demo: missing Message content role")
		}
		return appDraft(message.ContentOwner(role.Owner, role.Key), label, "Message 草稿").Render(ctx, w)
	})
}
func appNotificationDraft(label string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role, ok := notification.ContentRole(ctx)
		if !ok || role.Part != "description" {
			return fmt.Errorf("app demo: missing Notification description role")
		}
		return appDraft(notification.ContentOwner(role.Owner, role.Key), label, "Notification 草稿").Render(ctx, w)
	})
}

func appRegionDemo(mux *http.ServeMux, server *antgo.App, profile, prefix, ownerID string) (templ.Component, error) {
	ref := appui.NewRef(ownerID)
	services := ref.Instance()
	var body func(string) templ.Component
	check := func(ctx context.Context) error {
		current, err := appui.Current(ctx)
		if err != nil {
			return err
		}
		if current.Message.ID() != services.Message.ID() || current.Notification.ID() != services.Notification.ID() || current.Modal.ID() != services.Modal.ID() {
			return fmt.Errorf("app demo: HTTP did not restore the nearest App")
		}
		return nil
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/app/"+profile+"/refresh", func(ctx context.Context, _ button.Click) (event.Result, error) {
		if err := check(ctx); err != nil {
			return event.Result{}, err
		}
		return event.Result{Fragments: []event.Fragment{event.Replace(prefix+"-region", body("1"))}}, nil
	}, event.WithRegions(prefix+"-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), server.EventHandler(refresh))
	remove, err := event.NewEndpoint[button.Click]("/actions/app/"+profile+"/remove", func(ctx context.Context, _ button.Click) (event.Result, error) {
		if err := check(ctx); err != nil {
			return event.Result{}, err
		}
		return event.Result{Fragments: []event.Fragment{event.Replace(prefix+"-region", element.New("span", element.Props{ID: prefix + "-removed"}, antgo.Text("App 已卸载")))}}, nil
	}, event.WithRegions(prefix+"-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(remove.Path(), server.EventHandler(remove))
	restore, err := event.NewEndpoint[button.Click]("/actions/app/"+profile+"/restore", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(prefix+"-region", body("0"))}}, nil
	}, event.WithRegions(prefix+"-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(restore.Path(), server.EventHandler(restore))
	draftKey := key.String("draft")
	dialog := modalMethodProps(prefix+"-dialog", "App 中的 Go 备注", "")
	dialog.Type = modal.ConfirmType
	dialog.Content = content.View(appDraft(modal.MethodContentOwner(services.Modal.ID(), dialog.Key), "App Modal draft", "Modal 草稿", appDemoRow(button.New(button.Props{ID: prefix + "-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新 App 区域")), button.New(button.Props{ID: prefix + "-remove", OnClick: remove.Binding()}, antgo.Text("卸载 App")))))
	props := appDemoProps(ref)
	props.Message.Top = option.Some[any](460)
	props.Notification.Placement = option.Some(notification.BottomRight)
	props.MessageSources = []message.Args{{Key: draftKey, Type: message.InfoType, Content: content.View(appMessageDraft("App Message draft")), Attrs: templ.Attributes{"data-app-owner": services.Message.ID()}}}
	props.NotificationSources = []notification.Args{{Key: draftKey, Type: notification.InfoType, Title: content.Text("App Go 通知"), Description: content.View(appNotificationDraft("App Notification draft")), Attrs: templ.Attributes{"data-app-owner": services.Notification.ID()}}}
	props.ModalSources = []modal.MethodProps{dialog}
	body = func(revision string) templ.Component {
		return appui.New(props, appDemoColumn(element.New("span", element.Props{ID: prefix + "-revision"}, antgo.Text(revision)), appDemoButton(prefix+"-open", "打开三种 Go 内容", services.Message.OpenSource(draftKey), services.Notification.OpenSource(draftKey), services.Modal.OpenSource(dialog.Key))))
	}
	return appDemoColumn(antgo.Region(prefix+"-region", body("0")), button.New(button.Props{ID: prefix + "-restore", OnClick: restore.Binding()}, antgo.Text("重新挂载 App"))), nil
}

func AppScenarios(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	basicRef := appui.NewRef("app-normal-basic")
	basic := appui.New(appDemoProps(basicRef), appCurrentButtons("app-normal-basic", "当前应用"))
	outerRef, innerRef := appui.NewRef("app-normal-outer"), appui.NewRef("app-normal-inner")
	outer := appDemoProps(outerRef)
	outer.Message.MaxCount, outer.Message.Stack = option.Some(2.0), option.Some[any](true)
	outer.Notification.MaxCount = option.Some(2.0)
	inner := appui.Props{Ref: innerRef, Message: &appui.MessageConfig{Top: option.Some[any](280), Stack: option.Some[any](false)}, Notification: &appui.NotificationConfig{Placement: option.Some(notification.TopLeft)}}
	bulk := func(prefix string) templ.Component {
		return appCurrentView(func(services appui.Instance) templ.Component {
			actions := []event.Action{}
			for i := 0; i < 3; i++ {
				actions = append(actions, services.Message.Info(message.Args{Key: key.String(fmt.Sprintf("nested-%d", i)), Content: content.Text(fmt.Sprintf("子应用提示 %d", i+1)), Attrs: templ.Attributes{"data-app-owner": services.Message.ID()}}), services.Notification.Info(notification.Args{Key: key.String(fmt.Sprintf("nested-%d", i)), Title: content.Text(fmt.Sprintf("子应用通知 %d", i+1)), Attrs: templ.Attributes{"data-app-owner": services.Notification.ID()}}))
			}
			return appDemoRow(appDemoButton(prefix+"-bulk", "同时加入三条提示与通知", actions...), appDemoButton(prefix+"-clear", "清空子应用", services.Message.Destroy(), services.Notification.Destroy()))
		})
	}
	nested := appui.New(outer, appDemoColumn(antgo.Text("父级设置 MaxCount=2 与持续显示；子级只覆盖位置和 Message.stack=false。"), appui.New(inner, bulk("app-normal-inner"))))
	themeRef := appui.NewRef("app-normal-themed")
	themed := config.Provider(config.Props{Direction: config.RTL, Theme: &theme.Config{Token: theme.Token{"colorPrimary": "#722ed1", "colorInfo": "#722ed1", "colorText": "#531dab", "colorBgElevated": "#f9f0ff"}}}, appui.New(appDemoProps(themeRef), appCurrentButtons("app-normal-themed", "紫色 RTL 应用")))
	transparent := appDemoProps(appui.NewRef("app-normal-transparent"))
	transparent.Component, transparent.Style = false, nil
	boxless := element.New("section", element.Props{ID: "app-normal-transparent-host"}, appui.New(transparent, element.New("span", element.Props{ID: "app-normal-transparent-marker"}, antgo.Text("App 不生成展示容器，三服务上下文仍可用。")), appCurrentButtons("app-normal-transparent", "无容器应用")))
	singleRef := appui.NewRef("app-normal-single")
	updated, err := event.NewEndpoint[button.Click]("/events/app/normal/current", func(ctx context.Context, _ button.Click) (event.Result, error) {
		services, err := appui.Current(ctx)
		if err != nil {
			return event.Result{}, err
		}
		if services.Message.ID() != singleRef.Instance().Message.ID() {
			return event.Result{}, fmt.Errorf("app demo: HTTP Current returned another App")
		}
		return event.Result{Commands: []event.Command{services.Message.Success(message.Args{Key: key.String("single"), Content: content.Text("HTTP Current 已更新同 Key"), Attrs: templ.Attributes{"data-app-owner": services.Message.ID()}})}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(updated.Path(), server.EventHandler(updated))
	single := appui.New(appDemoProps(singleRef), appDemoRow(appDemoButton("app-normal-single-open", "使用 Ref.Instance 打开", singleRef.Instance().Message.Info(message.Args{Key: key.String("single"), Content: content.Text("同一个 App Message 实例"), Attrs: templ.Attributes{"data-app-owner": singleRef.Instance().Message.ID()}})), button.New(button.Props{ID: "app-normal-single-update", OnClick: updated.Binding()}, antgo.Text("通过 HTTP Current 更新")), appDemoButton("app-normal-single-clear", "关闭此提示", singleRef.Instance().Message.Destroy())))
	region, err := appRegionDemo(mux, server, "normal", "app-normal-content", "app-normal-region-owner")
	if err != nil {
		return nil, err
	}
	return []Scenario{
		{ID: "app-basic", Title: "最近一层 App 的三服务", Description: "Current(ctx) 取得当前 App 的 Message、Notification 与 Modal；每次调用都使用这一层已经存在的 Holder。", Content: basic},
		{ID: "app-nested", Title: "嵌套配置逐字段继承", Description: "子应用继承父级 duration 与 MaxCount，只覆盖自己声明的位置和 stack；三条请求最终各保留两条。", Content: nested},
		{ID: "app-themed", Title: "Provider 主题与 RTL", Description: "三服务沿 App 声明位置继承紫色主题与 RTL，无需使用根级静态方法。", Content: themed},
		{ID: "app-transparent", Title: "不生成展示容器", Description: "Component=false 保留逻辑 Ref 和服务上下文，可用于已经存在自己的页面容器的场景。", Content: boxless},
		{ID: "app-single", Title: "Ref 与 HTTP Current 共用队列", Description: "Ref.Instance 与真实 HTTP 端点里的 Current 指向同一套服务。同 Key 更新保留一条提示，不另建第二套队列。", Content: single},
		{ID: "app-content", Title: "Region 生命周期与真实 Go 草稿", Description: "先取消 Modal 编辑提示与通知，再重新打开填写对话框。同身份 App 刷新恢复三份草稿；卸载清除服务，重新挂载从初始内容开始。", Wide: true, Content: region},
	}, nil
}
