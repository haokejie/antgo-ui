package demos

import (
	"context"
	"fmt"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	appui "github.com/haokejie/antgo-ui/components/app"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
)

func AppAudit(mux *http.ServeMux, server *antgo.App) ([]Scenario, error) {
	outerRef, innerRef := appui.NewRef("app-audit-outer"), appui.NewRef("app-audit-inner")
	current, err := event.NewEndpoint[button.Click]("/events/app/context/current", func(ctx context.Context, _ button.Click) (event.Result, error) {
		services, err := appui.Current(ctx)
		if err != nil {
			return event.Result{}, err
		}
		if services.Message.ID() != innerRef.Instance().Message.ID() || services.Notification.ID() != innerRef.Instance().Notification.ID() || services.Modal.ID() != innerRef.Instance().Modal.ID() {
			return event.Result{}, fmt.Errorf("app audit: HTTP did not select the nearest App")
		}
		return event.Result{Commands: []event.Command{services.Message.Success(message.Args{Key: key.String("current"), Content: content.Text("HTTP 内层更新"), Attrs: map[string]any{"data-app-owner": services.Message.ID()}})}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(current.Path(), server.EventHandler(current))
	outerProps, innerProps := appDemoProps(outerRef), appDemoProps(innerRef)
	innerProps.Message.Top = option.Some[any](280)
	innerProps.Notification.Placement = option.Some(notification.BottomLeft)
	contextView := appui.New(outerProps, appDemoColumn(appCurrentButtons("app-audit-outer", "外层应用"), appui.New(innerProps, appCurrentButtons("app-audit-inner", "内层应用"), button.New(button.Props{ID: "app-audit-current-http", OnClick: current.Binding()}, antgo.Text("HTTP 更新内层 Current")))))
	parent := appDemoProps(appui.NewRef("app-audit-parent"))
	parent.Message.MaxCount, parent.Message.Stack, parent.Message.ClassNames = option.Some(2.0), option.Some[any](true), semantic.ClassNames{"root": "app-parent-notice"}
	parent.Notification.MaxCount = option.Some(2.0)
	child := appui.Props{Ref: appui.NewRef("app-audit-child"), Message: &appui.MessageConfig{Top: option.Some[any](280), Stack: option.Some[any](false), ClassNames: semantic.ClassNames{}}, Notification: &appui.NotificationConfig{Placement: option.Some(notification.TopLeft)}}
	nestedView := appui.New(parent, appui.New(child, appCurrentView(func(services appui.Instance) templ.Component {
		actions := []event.Action{}
		for i := 0; i < 3; i++ {
			actions = append(actions, services.Message.Info(message.Args{Key: key.String(fmt.Sprintf("nested-%d", i)), Content: content.Text(fmt.Sprintf("子应用提示 %d", i+1)), Attrs: map[string]any{"data-app-owner": services.Message.ID()}}), services.Notification.Info(notification.Args{Key: key.String(fmt.Sprintf("nested-%d", i)), Title: content.Text(fmt.Sprintf("子应用通知 %d", i+1)), Attrs: map[string]any{"data-app-owner": services.Notification.ID()}}))
		}
		return appDemoRow(appDemoButton("app-audit-nested-open", "加入三条提示与通知", actions...), appDemoButton("app-audit-nested-clear", "清空子应用", services.Message.Destroy(), services.Notification.Destroy()))
	})))
	region, err := appRegionDemo(mux, server, "region", "app-audit-content", "app-audit-region")
	if err != nil {
		return nil, err
	}
	result := []Scenario{}
	for _, item := range []struct {
		name string
		body templ.Component
	}{{"context", contextView}, {"nested", nestedView}, {"region", region}} {
		result = append(result, Scenario{ID: "app-" + item.name + "-demo", Title: item.name, Description: "Native App " + item.name + " audit", Wide: true, Content: config.Provider(config.Props{ID: "app-" + item.name + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "app-audit"}}}, element.New("div", element.Props{ID: "app-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "16px", "width": "720px", "max-width": "100%"}}, item.body))})
	}
	return result, nil
}
