package demos

import (
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

const NotificationExample = `notices := notification.NewRef("page-notices")
antgo.Group(
    notification.NewHolder(notification.HolderProps{Ref: notices}),
    button.New(button.Props{
        OnClick: event.Do[button.Click](notices.Success(notification.Args{
            Title: content.Text("保存成功"),
            Description: content.Text("修改已保存，可以继续编辑。"),
        })),
    }, antgo.Text("显示通知")),
)`

func NotificationScenarios(_ *http.ServeMux, _ *antgo.App) ([]Scenario, error) {
	row := func(children ...templ.Component) templ.Component {
		return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "align-items": "center", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
	}
	trigger := func(id, label string, actions ...event.Action) templ.Component {
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](actions...)}, antgo.Text(label))
	}

	basic := notification.NewRef("notification-normal-basic")
	basicButtons := []templ.Component{notification.NewHolder(notification.HolderProps{Ref: basic})}
	for _, kind := range []struct {
		name, label, title, description string
		typeName                        notification.Type
	}{
		{"success", "成功", "保存成功", "项目设置已保存，可以继续编辑。", notification.SuccessType},
		{"info", "信息", "有新的更新", "打开项目动态，查看团队最近的工作。", notification.InfoType},
		{"warning", "警告", "存储空间即将用完", "请整理不再使用的附件，为后续上传留出空间。", notification.WarningType},
		{"error", "错误", "本次上传未完成", "请检查网络连接后重新上传文件。", notification.ErrorType},
	} {
		basicButtons = append(basicButtons, trigger("notification-normal-"+kind.name, kind.label, basic.Open(notification.Args{Type: kind.typeName, Title: content.Text(kind.title), Description: content.Text(kind.description)})))
	}

	positions := notification.NewRef("notification-normal-placement")
	placementButtons := []templ.Component{notification.NewHolder(notification.HolderProps{Ref: positions})}
	for _, position := range []struct {
		placement notification.Placement
		label     string
	}{
		{notification.TopLeft, "左上角"}, {notification.Top, "顶部居中"}, {notification.TopRight, "右上角"},
		{notification.BottomLeft, "左下角"}, {notification.Bottom, "底部居中"}, {notification.BottomRight, "右下角"},
	} {
		placementButtons = append(placementButtons, trigger("notification-normal-placement-"+string(position.placement), position.label, positions.Info(notification.Args{Key: key.String(string(position.placement)), Placement: position.placement, Title: content.Text(position.label + "通知"), Description: content.Text("通过 Placement 选择通知出现的位置。")})))
	}

	updates := notification.NewRef("notification-normal-update")
	taskKey := key.String("upload")
	updateButtons := []templ.Component{
		notification.NewHolder(notification.HolderProps{Ref: updates, MaxCount: option.Some(2.0), Duration: option.Null[any](), Stack: false}),
		trigger("notification-normal-create", "创建上传通知", updates.Info(notification.Args{Key: taskKey, Title: content.Text("正在上传文件"), Description: content.Text("使用相同 Key 更新这条通知。")})),
		trigger("notification-normal-complete", "更新为完成", updates.Success(notification.Args{Key: taskKey, Title: content.Text("上传完成"), Description: content.Text("相同 Key 的通知已更新为成功状态。")})),
		trigger("notification-normal-reminder-one", "加入第一条提醒", updates.Open(notification.Args{Key: key.String("reminder-one"), Title: content.Text("第一条提醒"), Description: content.Text("此组同时保留至多两条通知。")})),
		trigger("notification-normal-reminder-two", "加入第二条提醒", updates.Open(notification.Args{Key: key.String("reminder-two"), Title: content.Text("第二条提醒"), Description: content.Text("超出 MaxCount 时移除最早的一条。")})),
		trigger("notification-normal-update-clear", "清空此组", updates.Destroy()),
	}

	stacked := notification.NewRef("notification-normal-stack")
	stackActions := make([]event.Action, 4)
	for index, title := range []string{"需求文档已更新", "设计稿可以查看", "开发任务已分配", "本周进度已汇总"} {
		stackActions[index] = stacked.Info(notification.Args{Key: key.String(title), Title: content.Text(title), Description: content.Text("悬停查看堆叠内容，并暂停自动关闭倒计时。")})
	}

	goContent := notification.NewRef("notification-normal-content")
	contentKey := key.String("project-note")
	contentHolder := notification.NewHolder(notification.HolderProps{
		Ref: goContent, Placement: notification.BottomRight,
		Sources: []notification.Args{{
			Key: contentKey, Title: content.Text("编辑项目备注"), Duration: option.Null[any](),
			Description: content.View(input.New(input.Props{ID: "notification-normal-note", Key: key.String("notification-note"), DefaultValue: option.Some("为本次更新添加备注"), Style: semantic.Style{"width": "100%"}, Attrs: templ.Attributes{"aria-label": "通知中的项目备注"}})),
			Actions:     content.View(button.New(button.Props{ID: "notification-normal-note-done", Type: button.Primary, OnClick: event.Do[button.Click](goContent.Destroy(contentKey))}, antgo.Text("完成"))),
		}},
		Styles: semantic.Styles{"description": {"margin-block-start": "12px"}},
	})
	local := config.Provider(config.Props{Notification: &config.NotificationConfig{Config: semantic.Config{Styles: semantic.Styles{"root": {"border": "1px solid #91caff"}, "title": {"color": "#0958d9"}}}}}, row(
		contentHolder,
		trigger("notification-normal-content-open", "打开备注通知", goContent.OpenSource(contentKey)),
		trigger("notification-normal-content-clear", "关闭备注通知", goContent.Destroy(contentKey)),
	))

	return []Scenario{
		{ID: "notification-basic", Title: "四种通知类型", Description: "成功、信息、警告和错误通知分别使用对应图标；默认 4.5 秒后关闭，也可点击关闭按钮。", Content: row(basicButtons...)},
		{ID: "notification-placement", Title: "通知位置", Description: "支持顶部、底部及四个角落；每条通知可单独选择 Placement。", Content: row(placementButtons...)},
		{ID: "notification-update", Title: "更新通知与数量限制", Description: "相同 Key 更新已有通知。此组设置 MaxCount 为 2，并保留通知直到手动关闭；继续加入提醒可观察最早通知被移除。", Content: row(updateButtons...)},
		{ID: "notification-stack", Title: "堆叠与关闭进度", Description: "一次打开四条通知，超过三条后堆叠显示；悬停展开并暂停 12 秒倒计时，移开后继续。", Content: row(
			notification.NewHolder(notification.HolderProps{Ref: stacked, Stack: notification.StackConfig{Threshold: option.Some(3.0)}, Duration: option.Some[any](12.0), ShowProgress: option.Some(true), PauseOnHover: option.Some(true)}),
			trigger("notification-normal-stack-open", "打开四条通知", stackActions...),
			trigger("notification-normal-stack-clear", "清空堆叠通知", stacked.Destroy()),
		)},
		{ID: "notification-content", Title: "Go 内容与局部配置", Description: "通知内嵌真实 Input 和 Button。输入备注后点击完成关闭；此 Holder 使用局部 Provider 的标题颜色与边框，并单独设置内容间距。", Content: local},
	}, nil
}
