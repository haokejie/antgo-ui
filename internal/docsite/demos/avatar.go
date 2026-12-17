package demos

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

const avatarGoodImage = "data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2232%22%20height%3D%2224%22%3E%3Crect%20width%3D%2232%22%20height%3D%2224%22%20fill%3D%22%232468ac%22%2F%3E%3C%2Fsvg%3E"

func avatarMembers() []templ.Component {
	return []templ.Component{avatar.New(avatar.Props{Body: content.Text("周"), Style: semantic.Style{"background": "#1677ff"}}), avatar.New(avatar.Props{Body: content.Text("王"), Style: semantic.Style{"background": "#52c41a"}}), avatar.New(avatar.Props{Body: content.Text("陈"), Style: semantic.Style{"background": "#722ed1"}}), avatar.New(avatar.Props{Body: content.Text("李"), Style: semantic.Style{"background": "#fa8c16"}})}
}
func AvatarRegion(mode string) templ.Component {
	if mode == "open-class" {
		return avatar.Group(avatar.GroupProps{ID: "avatar-region-group", Max: &avatar.Max{Count: option.Some(1.0), Popover: &popover.Props{ID: "avatar-state-class", DefaultOpen: option.Some(true), OpenClass: "ant-avatar-image", Trigger: []string{"click"}}}}, avatar.New(avatar.Props{Body: content.Text("A")}), avatar.New(avatar.Props{Body: content.Text("B")}))
	}
	if mode == "kind-avatar" {
		return avatar.New(avatar.Props{ID: "avatar-region-group", Body: content.Text("Portrait")})
	}
	if mode == "empty" {
		return antgo.Text("头像区域已卸载")
	}
	p := avatar.Props{ID: "avatar-region-kept", Key: key.String("kept"), Size: 32, Gap: option.Some(4.0), Body: content.Text("Long Avatar Name")}
	switch mode {
	case "large":
		p.Size = 64
	case "gap":
		p.Gap = option.Some(3.0)
	case "oversized-gap":
		p.Gap = option.Some(100.0)
	case "short":
		p.Body = content.Text("AB")
	case "image":
		p.Src = content.Text(avatarGoodImage)
	case "bad-image":
		p.Src = content.Text("data:image/png;base64,broken")
	case "null-src":
		p.Src = content.Null()
	case "bad":
		p.Style = semantic.Style{"color": "red;display:none"}
	case "reset":
		p.Key = key.String("reset")
	}
	node := avatar.Group(avatar.GroupProps{ID: "avatar-region-group", Size: "large", Shape: avatar.Square}, avatar.New(p), antgo.Region("avatar-nested-region", avatar.New(avatar.Props{ID: "avatar-context-child", Body: content.Text("Ctx")})))
	if mode == "late" {
		return antgo.Group(node, templ.ComponentFunc(func(context.Context, io.Writer) error { return errors.New("avatar late demo failure") }))
	}
	return node
}
func Avatars(region event.Binding[input.Change]) []Scenario {
	text := state.New("avatar-local-text", "AntGo UI")
	clickNotice := state.New("avatar-click-notice", "尚未点击")
	txnSrc := state.New("avatar-transaction-src", avatarGoodImage)
	notice := state.New("avatar-image-notice", "等待图片错误")
	src := state.New("avatar-local-src", avatarGoodImage)
	preserve := state.New("avatar-preserve", false)
	rows := func(nodes ...templ.Component) templ.Component { return popoverRow(nodes...) }
	return []Scenario{
		{ID: "avatar-basic-demo", Title: "文字、图片与图标", Content: rows(avatar.New(avatar.Props{ID: "avatar-basic", Body: content.Text("AG"), Attrs: templ.Attributes{"role": "button", "tabindex": 0}, OnClick: event.Do[event.DOMEvent](state.Set(clickNotice, "已点击头像"))}), avatar.New(avatar.Props{ID: "avatar-image", Src: content.Text(avatarGoodImage), Alt: option.Some("成员头像")}), avatar.New(avatar.Props{ID: "avatar-icon", Icon: content.View(avatarAuditSVG(nil))}), avatar.New(avatar.Props{ID: "avatar-square", Shape: avatar.Square, Body: content.Text("方")}), input.New(input.Props{ID: "avatar-click-notice", Bind: state.Bind(clickNotice), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "头像点击结果"}}))},
		{ID: "avatar-size-demo", Title: "预设与数字尺寸", Content: rows(avatar.New(avatar.Props{ID: "avatar-small", Size: "small", Body: content.Text("S")}), avatar.New(avatar.Props{ID: "avatar-medium", Size: "medium", Body: content.Text("M")}), avatar.New(avatar.Props{ID: "avatar-large", Size: "large", Body: content.Text("L")}), avatar.New(avatar.Props{ID: "avatar-numeric", Size: 64, Icon: content.View(avatarAuditSVG(nil))}), avatar.New(avatar.Props{ID: "avatar-zero", Size: 0, Body: content.Number(0)}))},
		{ID: "avatar-text-demo", Title: "自动缩放与本地文字", Description: "只观察文字容器尺寸；size 单独变化保持既有 scale。Gap 改变会重新测量。", Content: rows(input.New(input.Props{ID: "avatar-text-editor", Bind: state.Bind(text), Attrs: templ.Attributes{"aria-label": "头像文字"}}), avatar.New(avatar.Props{ID: "avatar-bound-text", BindText: state.Bind(text), Gap: option.Some(4.0)}))},
		{ID: "avatar-image-demo", Title: "图片失败与显式策略", Description: "失败默认使用 icon 或文字。PreserveImageOnError / PreserveImageWhen 对应原生 onError 严格返回 false；OnError 只通知。", Content: rows(input.New(input.Props{ID: "avatar-src-editor", Bind: state.Bind(src), Attrs: templ.Attributes{"aria-label": "头像图片地址"}}), avatar.New(avatar.Props{ID: "avatar-bound-image", BindSrc: state.Bind(src), Body: content.Text("AG"), PreserveImageWhen: state.Is(preserve, true)}), button.New(button.Props{ID: "avatar-toggle-preserve", OnClick: event.Do[button.Click](state.Toggle(preserve))}, antgo.Text("切换保留图片")), avatar.New(avatar.Props{ID: "avatar-image-fallback", Src: content.Text("data:image/png;base64,broken"), Body: content.Text("退")}), avatar.New(avatar.Props{ID: "avatar-image-icon-fallback", Src: content.Text("data:image/png;base64,broken"), Icon: content.View(avatarAuditSVG(nil))}))},
		{ID: "avatar-managed-demo", Title: "自定义回退内容与错误通知", Content: rows(button.New(button.Props{ID: "avatar-transaction-break", OnClick: event.Do[button.Click](state.Set(txnSrc, "data:image/png;base64,AA=="))}, antgo.Text("模拟图片失败")), avatar.New(avatar.Props{ID: "avatar-transaction", Size: 96, BindSrc: state.Bind(txnSrc), Body: content.View(input.New(input.Props{ID: "avatar-transaction-child", DefaultValue: option.Some("回退草稿"), Attrs: templ.Attributes{"aria-label": "回退内容草稿"}})), OnError: event.Do[avatar.ImageError](state.Set(notice, "已收到图片错误"))}), input.New(input.Props{ID: "avatar-image-notice", Bind: state.Bind(notice), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "图片错误通知"}}))},
		{ID: "avatar-responsive-demo", Title: "七断点响应式尺寸", Content: rows(avatar.New(avatar.Props{ID: "avatar-responsive", Size: avatar.Responsive{"xs": 24, "sm": 32, "md": 40, "lg": 64, "xl": 80, "xxl": 100, "xxxl": 120}, Body: content.Text("AntGo")}), avatar.New(avatar.Props{ID: "avatar-responsive-zero", Size: avatar.Responsive{"xs": 24, "lg": 0}, Body: content.Text("0")}))},
		{ID: "avatar-group-demo", Title: "头像组与溢出卡片", Content: rows(avatar.Group(avatar.GroupProps{ID: "avatar-group", Max: &avatar.Max{Count: option.Some(2.0), Popover: &popover.Props{ID: "avatar-overflow", Trigger: []string{"click"}}}}, avatarMembers()...), avatar.Group(avatar.GroupProps{ID: "avatar-group-square", Size: "large", Shape: avatar.Square}, avatarMembers()...))},
		{ID: "avatar-destroy-demo", Title: "溢出内容销毁与保留", Description: "Group 默认 destroyOnHidden=true；显式 false 保留草稿。", Content: rows(avatar.Group(avatar.GroupProps{ID: "avatar-destroy-group", Max: &avatar.Max{Count: option.Some(1.0), Popover: &popover.Props{ID: "avatar-destroy-popover", Trigger: []string{"click"}, Content: content.View(input.New(input.Props{ID: "avatar-destroy-input", DefaultValue: option.Some("初始草稿")}))}}}, avatarMembers()...), avatar.Group(avatar.GroupProps{ID: "avatar-retain-group", Max: &avatar.Max{Count: option.Some(1.0), Popover: &popover.Props{ID: "avatar-retain-popover", Trigger: []string{"click"}, DestroyOnHidden: option.Some(false), Content: content.View(input.New(input.Props{ID: "avatar-retain-input", DefaultValue: option.Some("保留草稿")}))}}}, avatarMembers()...))},
		{ID: "avatar-caller-class-demo", Title: "组成员的原生类名", Content: config.Provider(config.Props{Avatar: &config.AvatarConfig{Class: "ant-popover-open"}}, avatar.Group(avatar.GroupProps{ID: "avatar-caller-group", Size: "large", Max: &avatar.Max{Count: option.Some(1.0), Popover: &popover.Props{ID: "avatar-caller-popover", Trigger: []string{"click"}}}}, avatarMembers()...))},
		{ID: "avatar-provider-demo", Title: "Provider 与局部样式", Content: config.Provider(config.Props{Avatar: &config.AvatarConfig{Class: "avatar-provider", Style: semantic.Style{"background": "#f56a00", "color": "white"}}, ComponentSize: config.Small}, rows(avatar.New(avatar.Props{ID: "avatar-provider-inherited", Body: content.Text("P")}), config.Provider(config.Props{Avatar: &config.AvatarConfig{}}, avatar.New(avatar.Props{ID: "avatar-provider-clear", Body: content.Text("清")}))))},
		{ID: "avatar-region-demo", Title: "真实 Go Region 与组上下文", Description: "输入 large / gap / oversized-gap / short / image / bad-image / null-src / kind-avatar / open-class / reset / bad / late / empty。错误不提交。", Wide: true, Content: rows(input.New(input.Props{ID: "avatar-region-editor", OnChange: region, Attrs: templ.Attributes{"aria-label": "头像区域模式"}}), antgo.Region("avatar-region-target", AvatarRegion("same")))},
		{ID: "avatar-theme-demo", Title: "动态主题与十二个 token", Wide: true, Content: config.Provider(config.Props{ID: "avatar-theme-scope", Theme: &theme.Config{}}, themePanel("avatar-theme-panel", "Avatar · 主题", themeButton("avatar-theme-default", "默认", config.SetTheme("avatar-theme-scope", theme.Config{})), themeButton("avatar-theme-dark", "暗色", config.SetTheme("avatar-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("avatar-theme-compact", "紧凑", config.SetTheme("avatar-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})), themeButton("avatar-theme-token", "组件 token", config.SetTheme("avatar-theme-scope", theme.Config{Components: map[string]theme.Component{"Avatar": {Token: theme.Token{"containerSize": 48, "groupOverlapping": -12, "groupBorderColor": "#722ed1"}}}})), themeButton("avatar-theme-breakpoint", "LG 切换到 1100px", config.SetToken(config.TokenTarget{Scope: "avatar-theme-scope", Name: "screenLG"}, 1100)), avatar.New(avatar.Props{ID: "avatar-theme-responsive", Size: avatar.Responsive{"xs": 24, "md": 40, "lg": 64}, Body: content.Text("LG")}), avatar.Group(avatar.GroupProps{ID: "avatar-themed-group", Max: &avatar.Max{Count: option.Some(2.0), Popover: &popover.Props{ID: "avatar-themed-overflow", Trigger: []string{"click"}}}}, avatarMembers()...)))},
	}
}
