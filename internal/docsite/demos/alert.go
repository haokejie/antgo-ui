package demos

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/skeleton"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

func alertList(nodes ...templ.Component) templ.Component {
	return element.HTML("div")(templ.Attributes{"class": "demo-alert-list"}, antgo.Group(nodes...))
}
func AlertRegion(mode string, focus event.Binding[event.DOMEvent]) templ.Component {
	if mode == "empty" {
		return antgo.Text("区域已卸载")
	}
	p := alert.Props{ID: "alert-region-kept", Class: "demo-alert-responsive-example", ClassNames: semantic.ClassNames{"actions": "demo-alert-responsive-actions", "close": "demo-alert-responsive-close"}, Key: key.String("kept"), Title: content.Text("区域提示"), Description: content.Text("关闭后的同身份更新保持关闭，reset 则重新创建。"), Close: &alert.CloseConfig{}, Action: content.View(flex.New(flex.Props{ID: "alert-region-focus", Events: event.DOMEvents{{Type: event.Focus, Capture: true, Binding: focus}}}, input.New(input.Props{AutoFocus: mode == "autofocus" || mode == "reset", ID: "alert-region-child", Class: "demo-alert-region-input", Key: key.String("child"), DefaultValue: option.Some("提示内草稿"), Attrs: templ.Attributes{"aria-label": "提示内草稿"}})))}
	if mode == "slow" {
		p.Action = content.View(antgo.Group(skeleton.Button(skeleton.ElementProps{ID: "alert-region-skeleton"}), p.Action.Component()))
	}
	if mode == "bad" {
		p.Style = semantic.Style{"color": "red;display:none"}
	}
	node := alertList(alert.New(p), input.New(input.Props{ID: "alert-region-draft", Key: key.String("draft"), DefaultValue: option.Some("外部草稿"), Attrs: templ.Attributes{"aria-label": "提示外草稿"}}))
	if mode == "late" {
		return antgo.Group(node, templ.ComponentFunc(func(context.Context, io.Writer) error { return errors.New("alert: late demo failure") }))
	}
	return node
}
func Alerts(region event.Binding[input.Change], focus event.Binding[event.DOMEvent]) []Scenario {
	reply := state.New("alert-event-reply", "等待关闭")
	themeReply := state.New("alert-theme-reply", "等待关闭")
	status := []templ.Component{}
	descriptions := []templ.Component{}
	for _, kind := range []alert.Type{alert.Success, alert.Info, alert.Warning, alert.Error} {
		status = append(status, alert.New(alert.Props{Type: kind, Title: content.Text(string(kind)), ShowIcon: option.Some(true)}))
		descriptions = append(descriptions, alert.New(alert.Props{Type: kind, Title: content.Text("状态说明 · " + string(kind)), Description: content.Text("正文与标题独立声明，颜色和尺寸取当前主题。"), ShowIcon: option.Some(true)}))
	}
	return []Scenario{
		{ID: "alert-basic-demo", Title: "四种状态", Description: "默认 info、outlined。success / warning / error 及填充变体来自同一主题域。", Content: alertList(status...)},
		{ID: "alert-description-demo", Title: "标题与描述", Description: "描述的逻辑存在性决定布局，不依靠渲染后的 HTML 反推。", Content: alertList(descriptions...)},
		{ID: "alert-variant-demo", Title: "outlined 与 filled", Description: "filled 使用透明边框，保留完整盒模型。", Content: alertList(alert.New(alert.Props{ID: "alert-filled", Variant: alert.Filled, Type: alert.Success, Title: content.Text("填充成功提示"), ShowIcon: option.Some(true)}), alert.New(alert.Props{ID: "alert-outlined", Title: content.Text("描边信息提示")}))},
		{ID: "alert-close-demo", Title: "关闭、动画与回调", Description: "原生按钮可用键盘；关闭不接受 preventDefault 取消，仍冒泡；普通动画结束后发布 AfterClose，motion=false 立即移除且不发布。", Content: alertList(alert.New(alert.Props{ID: "alert-close", Title: content.Text("可以关闭的提示"), Close: &alert.CloseConfig{Attrs: templ.Attributes{"aria-label": "关闭提示"}, OnClose: event.Do[event.DOMEvent](state.Set(reply, "已触发关闭")), AfterClose: event.Do[struct{}](state.Set(reply, "动画结束"))}}), input.New(input.Props{ID: "alert-event-reply", Bind: state.Bind(reply), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "关闭回调结果"}}))},
		{ID: "alert-priority-demo", Title: "旧参数优先级", Description: "Close 对象的真值 Icon 优先；旧 CloseText 真值即使 Closable=false 也开启关闭；0 与空字符串保留原生存在性。", Content: alertList(alert.New(alert.Props{ID: "alert-close-text", Title: content.Text("旧关闭文本"), Closable: option.Some(false), CloseText: content.Text("知道了")}), alert.New(alert.Props{ID: "alert-close-zero", Title: content.Text("关闭图标为零"), CloseIcon: content.Number(0)}), alert.New(alert.Props{ID: "alert-close-empty", Title: content.Text("显式空关闭内容"), CloseIcon: content.Text("")}))},
		{ID: "alert-disabled-demo", Title: "禁用关闭按钮", Description: "Disabled 仅取局部 Close 对象；Provider.ComponentDisabled 不影响 Alert。", Content: config.Provider(config.Props{ComponentDisabled: option.Some(true)}, alertList(alert.New(alert.Props{ID: "alert-close-disabled", Title: content.Text("关闭按钮已禁用"), Close: &alert.CloseConfig{Disabled: true, Attrs: templ.Attributes{"aria-label": "禁用关闭"}}}), alert.New(alert.Props{ID: "alert-global-disabled", Title: content.Text("全局禁用不影响此关闭"), Closable: option.Some(true)})))},
		{ID: "alert-banner-demo", Title: "banner", Description: "省略 Type 时为 warning；省略 ShowIcon 时显示图标；零边框与零圆角。", Content: alertList(alert.New(alert.Props{ID: "alert-banner", Banner: true, Title: content.Text("维护通知：今晚进行例行升级"), Closable: option.Some(true)}), alert.New(alert.Props{Banner: true, Type: alert.Info, ShowIcon: option.Some(false), Title: content.Text("显式关闭图标的横幅")}))},
		{ID: "alert-action-demo", Title: "自定义图标与操作", Description: "Icon 外层始终为语义 span；Action 可以是普通 Go/templ 组件，关闭后按 owner 清理。", Content: alertList(alert.New(alert.Props{ID: "alert-action", Class: "demo-alert-responsive-example", ClassNames: semantic.ClassNames{"actions": "demo-alert-responsive-actions", "close": "demo-alert-responsive-close"}, Type: alert.Error, Title: content.Text("保存失败"), Description: content.Text("请检查网络后重试。"), ShowIcon: option.Some(true), Icon: content.View(icons.ExclamationCircleOutlined()), Action: content.View(flex.New(flex.Props{ID: "alert-action-controls", Wrap: true, Gap: "small"}, button.New(button.Props{ID: "alert-retry"}, antgo.Text("重试")), tag.New(tag.Props{ID: "alert-action-tag", Color: option.Some("blue"), Icon: tagAuditSVG, Closable: option.Some(true)}, antgo.Text("内嵌标签")))), Closable: option.Some(true)}))},
		{ID: "alert-provider-demo", Title: "Provider 与语义样式", Description: "七个语义部位，普通 Style 最后覆盖；非 nil Alert 配置整体替换。", Content: config.Provider(config.Props{ID: "alert-provider", Alert: &config.AlertConfig{Variant: alert.Filled, Closable: option.Some(true), Config: semantic.Config{Class: "alert-provider-class", Styles: semantic.Styles{"title": {"font-weight": "600"}}}, InfoIcon: providerIcon("info-circle")}}, alertList(alert.New(alert.Props{ID: "alert-provider-item", Title: content.Text("继承配置与自定义图标"), ShowIcon: option.Some(true)}), config.Provider(config.Props{Alert: &config.AlertConfig{}}, alert.New(alert.Props{ID: "alert-provider-reset", Title: content.Text("空配置重置继承")}))))},
		{ID: "alert-nested-demo", Title: "嵌套提示与前缀", Description: "同前缀结构样式沿固定上游影响后代；独立前缀保持自己的尺寸和间距。", Wide: true, Content: alertNestedExamples()},
		{ID: "alert-boundary-demo", Title: "Go 错误状态视图", Description: "ErrorBoundary 显式接收 Error / Stack，nil 时透明输出 children；不捕获 Go 渲染错误或模拟 React CSR componentDidCatch。", Content: alertList(alert.ErrorBoundary(alert.BoundaryProps{ID: "alert-error-view", Error: errors.New("请求处理失败"), Stack: "service.Save\nhandler.Update"}), alert.ErrorBoundary(alert.BoundaryProps{}, antgo.Text("nil 错误：正常内容")))},
		{ID: "alert-region-demo", Title: "Region 身份与回滚", Description: "same 保留关闭状态；reset 重新创建；bad / late 请求保留原区域与草稿。", Wide: true, Content: alertList(input.New(input.Props{ID: "alert-region-editor", OnChange: region, Attrs: templ.Attributes{"aria-label": "Alert 区域模式"}}), input.New(input.Props{ID: "alert-focus-reply", ReadOnly: true, Bind: state.Bind(state.New("alert-focus-reply", "")), Attrs: templ.Attributes{"aria-label": "内部焦点事件"}}), antgo.Region("alert-region-target", AlertRegion("same", focus)))},
		{ID: "alert-theme-demo", Title: "动态主题", Description: "切换默认、暗色与紧凑主题。零时长和同名 key 展示上游边界；默认或独立 key 可恢复。", Wide: true, Content: config.Provider(config.Props{ID: "alert-theme-scope", Theme: &theme.Config{}}, themePanel("alert-theme-panel", "Alert · 主题", themeButton("alert-theme-default", "默认", config.SetTheme("alert-theme-scope", theme.Config{})), themeButton("alert-theme-dark", "暗色", config.SetTheme("alert-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("alert-theme-compact", "紧凑", config.SetTheme("alert-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})), themeButton("alert-theme-motion-false", "关闭动效", config.SetTheme("alert-theme-scope", theme.Config{Token: theme.Token{"motion": false}})), themeButton("alert-theme-duration-zero", "零时长边界", config.SetTheme("alert-theme-scope", theme.Config{Token: theme.Token{"motionDurationSlow": "0s"}})), themeButton("alert-theme-key-collision", "同名 key 边界", config.SetTheme("alert-theme-scope", theme.Config{CSSVar: &theme.CSSVar{Key: "ant-alert-motion-leave-active"}})), themeButton("alert-theme-key-safe", "独立 key", config.SetTheme("alert-theme-scope", theme.Config{CSSVar: &theme.CSSVar{Key: "alert-safe-key"}})), input.New(input.Props{ID: "alert-theme-reply", Bind: state.Bind(themeReply), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "主题动画回调"}}), alert.New(alert.Props{ID: "alert-themed", Type: alert.Success, Title: content.Text("主题提示"), Description: content.Text("组件 token 同时决定圆角、内间距和图标尺寸。"), ShowIcon: option.Some(true), Close: &alert.CloseConfig{Attrs: templ.Attributes{"aria-label": "关闭主题提示"}, OnClose: event.Do[event.DOMEvent](state.Set(reply, "主题关闭")), AfterClose: event.Do[struct{}](state.Set(themeReply, "动画结束"))}})))},
	}
}

func alertNestedExamples() templ.Component {
	same := alert.New(alert.Props{ID: "alert-nested-same-inner", ShowIcon: option.Some(true), Title: content.Text("同前缀内层")})
	custom := alert.New(alert.Props{ID: "alert-nested-custom-inner", PrefixCls: "custom-alert", ShowIcon: option.Some(true), Title: content.Text("独立前缀内层")})
	return alertList(
		alert.New(alert.Props{ID: "alert-nested-same-outer", ShowIcon: option.Some(true), Description: content.Text("同前缀外层"), Action: content.View(same)}),
		alert.New(alert.Props{ID: "alert-nested-custom-outer", ShowIcon: option.Some(true), Description: content.Text("独立前缀外层"), Action: content.View(custom)}),
	)
}
