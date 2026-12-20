package docsite

import (
	"math"
	"strconv"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/badge"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/card"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/colorpicker"
	"github.com/haokejie/antgo-ui/components/datepicker"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/components/popconfirm"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/components/qrcode"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/rate"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/statistic"
	"github.com/haokejie/antgo-ui/components/steps"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/config"
	nodes "github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"

	"github.com/a-h/templ"
)

const (
	homeScope  = "home-theme-preview"
	homeBlue   = "#1677ff"
	homePurple = "#722ed1"
)

func homeTheme(algorithm ...theme.Algorithm) theme.Config {
	return theme.Config{Inherit: option.Some(false), Algorithm: algorithm}
}

func homeInitialTheme(dark bool) *theme.Config {
	initial := homeTheme()
	if dark {
		initial = homeTheme(theme.DarkAlgorithm)
	}
	return &initial
}

type studioTheme struct {
	name         state.Ref[string]
	color        state.Ref[colorpicker.Color]
	primary      state.Ref[string]
	blue, purple colorpicker.Color
}

func newStudioTheme(dark bool) (studioTheme, error) {
	name := "默认"
	if dark {
		name = "暗色"
	}
	blue, err := colorpicker.Parse(homeBlue)
	if err != nil {
		return studioTheme{}, err
	}
	purple, err := colorpicker.Parse(homePurple)
	if err != nil {
		return studioTheme{}, err
	}
	return studioTheme{
		name:    state.New("home-preset", name),
		color:   state.New("home-color-value", blue),
		primary: state.New("home-primary", homeBlue),
		blue:    blue, purple: purple,
	}, nil
}

func homePresets(studio studioTheme, dark bool) templ.Component {
	custom := homeTheme()
	custom.Token = theme.Token{"borderRadius": 12}
	var buttons []templ.Component
	for _, preset := range []struct {
		name    string
		icon    templ.Component
		spec    theme.Config
		color   colorpicker.Color
		primary string
		active  bool
	}{
		{"默认", icons.CheckOutlined(), homeTheme(), studio.blue, homeBlue, !dark},
		{"暗色", icons.MoonFilled(), homeTheme(theme.DarkAlgorithm), studio.blue, homeBlue, dark},
		{"紧凑", icons.CompressOutlined(), homeTheme(theme.CompactAlgorithm), studio.blue, homeBlue, false},
		{"自定义", icons.BgColorsOutlined(), custom, studio.purple, homePurple, false},
	} {
		buttons = append(buttons, button.New(button.Props{
			Type: button.Text, Icon: preset.icon,
			Attrs: templ.Attributes{"aria-label": preset.name, "aria-pressed": strconv.FormatBool(preset.active), "data-preset": preset.name},
			OnClick: event.Do[button.Click](
				state.Set(studio.primary, preset.primary), config.SetTheme(homeScope, preset.spec),
				state.Set(studio.color, preset.color), state.Set(studio.name, preset.name),
			),
		}, antgo.Text(preset.name)))
	}
	return antgo.Group(buttons...)
}

func homeFields(studio studioTheme) templ.Component {
	cities := []selectbox.Option{{Value: "北京"}, {Value: "杭州"}, {Value: "上海"}, {Value: "广州"}, {Value: "成都"}}
	return homeFieldRows(
		input.New(input.Props{Placeholder: "hi@example.com", Attrs: templ.Attributes{"aria-label": "示例邮箱"}}),
		selectbox.New(selectbox.Props[[]string]{Mode: selectbox.Multiple, DefaultValue: option.Some([]string{"北京", "杭州"}), Options: cities, Attrs: templ.Attributes{"aria-label": "城市"}}),
		colorpicker.New(colorpicker.Props{
			ID: "home-color", RenderMode: antgo.Server, Bind: state.Bind(studio.color), ShowText: true, DisabledAlpha: true,
			OnChange: event.Do[colorpicker.Change](
				state.Update(studio.primary, expr.Get(expr.Values(), expr.Literal("css"))),
				state.Set(studio.name, "自定义"),
			),
		}),
		datepicker.New(datepicker.Props{Placeholder: "选择日期", Attrs: templ.Attributes{"aria-label": "选择日期"}}),
	)
}

func homeChoices() templ.Component {
	return antgo.Group(
		checkbox.New(checkbox.Props{DefaultChecked: option.Some(true)}, antgo.Text("苹果")),
		checkbox.New(checkbox.Props{}, antgo.Text("梨")),
		radio.Group(radio.GroupProps[string]{DefaultValue: option.Some(new("苹果")), Options: []radio.GroupOption[string]{
			{Value: "苹果", Label: antgo.Text("苹果")}, {Value: "梨", Label: antgo.Text("梨")},
		}}),
		switcher.New(switcher.Props{DefaultChecked: option.Some(true), Attrs: templ.Attributes{"aria-label": "开关一"}}),
		switcher.New(switcher.Props{Attrs: templ.Attributes{"aria-label": "开关二"}}),
	)
}

func homeSteps() templ.Component {
	step := state.New("home-step", 1.0)
	var items []steps.Item
	for _, label := range []string{"已完成", "进行中", "待处理"} {
		items = append(items, steps.Item{Title: nodes.Text(label)})
	}
	return steps.New(steps.Props{Bind: state.Bind(step), Items: items, Responsive: option.Some(false)})
}

func homeStatuses() templ.Component {
	var items []templ.Component
	for _, s := range []struct {
		status badge.Status
		name   string
	}{
		{badge.Success, "成功"}, {badge.Processing, "处理中"}, {badge.Warning, "警告"}, {badge.Error, "错误"},
	} {
		items = append(items, badge.New(badge.Props{Status: option.Some(s.status), Text: nodes.Text(s.name)}))
	}
	return antgo.Group(items...)
}

func homeRatings() templ.Component {
	return antgo.Group(
		rate.New(rate.Props{DefaultValue: option.Some(4.0)}),
		tag.New(tag.Props{Color: option.Some("blue")}, antgo.Text("标签")),
		tag.New(tag.Props{Color: option.Some("red")}, antgo.Text("热销")),
		tag.New(tag.Props{Color: option.Some("geekblue")}, antgo.Text("新功能")),
	)
}

func homeVerification() templ.Component {
	otp := state.New("home-verification", "4320")
	ref := input.NewOTPRef("home-code")
	return antgo.Group(
		input.OTP(input.OTPProps{Ref: ref, Bind: state.Bind(otp), Variant: config.Filled, InputMode: "numeric",
			AutoComplete: option.Some("off"), OnChange: event.Do[input.OTPChange](message.Success("验证码已填完，仅供演示"))}),
		button.New(button.Props{Type: button.Link, OnClick: event.Do[button.Click](state.Set(otp, ""), ref.Focus(), message.Info("验证码已重置，演示不会发送邮件"))}, antgo.Text("重新发送")),
	)
}

type homeLoginData struct {
	Email, Password string
	Remember        bool
}

func homeLogin() templ.Component {
	ref := form.NewRef("home-login", option.Some(homeLoginData{Remember: true}))
	return form.New(form.Props[homeLoginData]{
		Ref: ref, Layout: "vertical", Attrs: templ.Attributes{"aria-label": "登录演示", "autocomplete": "off"},
		OnFinish: event.Do[form.Submit[homeLoginData]](ref.Reset(), message.Success("登录演示完成，未提交账号信息")),
	},
		form.Item(form.ItemProps{Name: form.Path("Email"), Rules: []form.Rule{form.Required("请输入邮箱地址"), {Type: "email", Message: "请输入有效的邮箱地址"}}},
			input.New(input.Props{Placeholder: "邮箱地址", Prefix: icons.MailOutlined(), AutoComplete: option.Some("off"), Attrs: templ.Attributes{"aria-label": "登录邮箱"}})),
		form.Item(form.ItemProps{Name: form.Path("Password"), Rules: []form.Rule{form.Required("请输入演示密码")}},
			input.Password(input.PasswordProps{Props: input.Props{Placeholder: "密码", Prefix: icons.LockOutlined(), AutoComplete: option.Some("new-password"), Attrs: templ.Attributes{"aria-label": "演示密码", "title": "本地演示，请勿输入真实密码"}}, VisibilityToggle: false})),
		homeLoginActions(),
		button.New(button.Props{HTMLType: button.Submit, Type: button.Primary, Block: true}, antgo.Text("登录")),
	)
}

func homeLoginOptions() templ.Component {
	return antgo.Group(
		form.Item(form.ItemProps{Name: form.Path("Remember"), NoStyle: true}, checkbox.New(checkbox.Props{}, antgo.Text("记住我"))),
		button.New(button.Props{Type: button.Link, OnClick: event.Do[button.Click](message.Info("这是本地演示，可填写任意演示密码"))}, antgo.Text("忘记密码")),
	)
}

func homeQR() templ.Component {
	return qrcode.New(qrcode.Props{Value: repositoryURL, Size: option.Some(144.0), Icon: "/static/home/mark.webp", IconSize: 32, ErrorLevel: qrcode.H})
}

func homeBars() templ.Component {
	return antgo.Group(
		progress.New(progress.Props{Percent: option.Some(50.0)}),
		progress.New(progress.Props{Percent: option.Some(70.0), Status: progress.Exception}),
	)
}

func homePeriod() templ.Component {
	return segmented.New(segmented.Props[string]{Options: segmented.Values("1 天", "7 天", "30 天", "自定义"), DefaultValue: option.Some("30 天"), Block: true, Style: semantic.Style{"width": "100%"}})
}

func homeSuccess() templ.Component {
	return alert.New(alert.Props{Title: nodes.Text("保存成功"), Description: nodes.Text("设置已更新。"), Type: "success", ShowIcon: option.Some(true), Closable: option.Some(true),
		Style: semantic.Style{"background": "var(--ant-color-bg-elevated)", "border-color": "var(--ant-color-border-secondary)", "box-shadow": "var(--ant-box-shadow-tertiary)"}})
}

func homeReport(total, done, active int) templ.Component {
	var tiles []templ.Component
	for _, row := range []struct {
		name   string
		count  int
		status badge.Status
	}{
		{"已完成", done, badge.Success}, {"进行中", active, badge.Processing}, {"待处理", total - done - active, badge.Warning},
	} {
		tiles = append(tiles, card.New(card.Props{},
			statistic.New(statistic.Props{Title: nodes.View(badge.New(badge.Props{Status: option.Some(row.status), Text: nodes.Text(row.name)})), Value: row.count}),
			progress.New(progress.Props{Percent: option.Some(math.Round(1000*float64(row.count)/float64(total)) / 10)})))
	}
	return flex.New(flex.Props{Class: "docs-studio-report", Gap: "middle", Wrap: true}, tiles...)
}

// The inline samples stay in the layout. Open the actual overlays only on demand
// so loading the homepage never moves focus, captures Escape or locks scrolling.
func homeDemoButtons(confirm, deletion state.Ref[bool]) templ.Component {
	notices := notification.NewRef("home-notifications")
	open := state.New("home-delete-modal", false)
	close := event.Do[event.DOMEvent](state.Set(open, false))
	return antgo.Group(
		button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](
			notices.Success(notification.Args{Title: nodes.Text("保存成功"), Description: nodes.Text("设置已更新。")}),
		)}, antgo.Text("主要按钮")),
		button.New(button.Props{Type: button.Primary, Danger: true, OnClick: event.Do[button.Click](state.Set(open, true))}, antgo.Text("危险按钮")),
		popconfirm.New(popconfirm.Props{
			Title:     nodes.Text("确认执行此操作？"),
			OnConfirm: event.Do[popconfirm.Confirm](state.Set(confirm, false), message.Success("操作演示完成")),
			OnCancel:  event.Do[popconfirm.Cancel](message.Info("已取消")),
		}, button.New(button.Props{}, antgo.Text("默认按钮"))),
		button.New(button.Props{Shape: button.Round, Color: "primary", Variant: button.Outlined,
			OnClick: event.Do[button.Click](state.Set(confirm, true), state.Set(deletion, true), message.Info("已恢复确认示例")),
		}, antgo.Text("圆角按钮")),
		notification.NewHolder(notification.HolderProps{Ref: notices}),
		modal.New(modal.Props{
			ID: "home-delete-preview", Bind: state.Bind(open), Title: nodes.Text("删除记录"),
			OnCancel: close, OnOk: event.Do[event.DOMEvent](state.Set(open, false), state.Set(deletion, false), message.Success("删除演示完成")),
		}, antgo.Text("此操作无法撤销。")),
	)
}
