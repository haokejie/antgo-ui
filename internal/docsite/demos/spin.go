package demos

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

func spinList(nodes ...templ.Component) templ.Component {
	return element.HTML("div")(templ.Attributes{"class": "spin-demo-list"}, antgo.Group(nodes...))
}
func spinCard(text string) templ.Component {
	return element.HTML("div")(templ.Attributes{"class": "spin-demo-card"}, antgo.Text(text))
}
func SpinRegion(mode string) templ.Component {
	return spinRegion(mode, state.New("spin-region-loading", true))
}
func spinRegion(mode string, loading state.Ref[bool]) templ.Component {
	if mode == "empty" {
		return antgo.Text("加载区域已卸载")
	}
	p := spin.Props{ID: "spin-region-kept", Key: key.String("kept"), AutoPercent: true, Description: content.Text("区域加载中"), Bind: state.Bind(loading)}
	if mode == "delayed" || mode == "delayed-again" {
		p.Delay = 700
	}
	if mode == "numeric" || mode == "zero" {
		p.AutoPercent = false
		p.Percent = option.Some(float64(50))
		if mode == "zero" {
			p.Percent = option.Some(float64(0))
		}
	}
	if mode == "owned" || mode == "owned-delayed" {
		p.AutoPercent = false
		p.RenderIndicator = func(attrs templ.Attributes, _ templ.Component) templ.Component {
			return element.HTML("span")(attrs, input.New(input.Props{ID: "spin-region-indicator-child", Key: key.String("indicatorchild"), DefaultValue: option.Some("指示器区域草稿"), Attrs: templ.Attributes{"aria-label": "区域指示器草稿"}}))
		}
		p.IndicatorStyle = semantic.Style{"width": "240px", "height": "32px"}
		if mode == "owned-delayed" {
			p.Delay = 700
		}
	}
	if mode == "stopped" {
		p.Bind = state.Binding[bool]{}
		p.Spinning = option.Some(false)
	}
	if mode == "bad" {
		p.Style = semantic.Style{"color": "red;display:none"}
	}
	node := spin.New(p, input.New(input.Props{ID: "spin-region-child", Key: key.String("child"), DefaultValue: option.Some("区域草稿"), Attrs: templ.Attributes{"aria-label": "加载区域内草稿"}}))
	if mode == "late" {
		return antgo.Group(node, templ.ComponentFunc(func(context.Context, io.Writer) error { return errors.New("spin: late demo failure") }))
	}
	return node
}
func Spins(region event.Binding[input.Change]) []Scenario {
	loading := state.New("spin-loading", false)
	delay := state.New("spin-delay-loading", false)
	percent := state.New("spin-progress-value", float64(0))
	auto := state.New("spin-auto-loading", false)
	fullscreen := state.New("spin-fullscreen-loading", false)
	custom := state.New("spin-custom-loading", false)
	regionLoading := state.New("spin-region-loading", true)
	return []Scenario{
		{ID: "spin-basic-demo", Title: "三种尺寸", Description: "默认中号、小号与大号；加载点沿当前主题尺寸。", Content: spinList(spin.New(spin.Props{ID: "spin-basic-small", Size: spin.Small}), spin.New(spin.Props{ID: "spin-basic-medium"}), spin.New(spin.Props{ID: "spin-basic-large", Size: spin.Large}))},
		{ID: "spin-description-demo", Title: "说明与嵌套内容", Description: "说明支持 Go / templ。嵌套内容保持在原位，加载中降低透明度并阻止指针操作。", Content: spin.New(spin.Props{ID: "spin-nested", Description: content.Text("正在读取报告…")}, spinCard("每份报告都保留自己的加载状态。"))},
		{ID: "spin-bind-demo", Title: "模型与内容身份", Description: "本地模型更新加载状态，正文和草稿保持同一节点。", Content: spinList(button.New(button.Props{ID: "spin-toggle", OnClick: event.Do[button.Click](state.Toggle(loading))}, antgo.Text("切换加载")), spin.New(spin.Props{ID: "spin-bind", Bind: state.Bind(loading), Description: content.Text("正在保存…")}, input.New(input.Props{ID: "spin-bind-child", DefaultValue: option.Some("编辑草稿"), Attrs: templ.Attributes{"aria-label": "加载正文草稿"}})))},
		{ID: "spin-delay-demo", Title: "延迟与取消", Description: "等待 700ms 后显示，等待期间关闭会取消；显示后重复更新不重启计时。", Content: spinList(button.New(button.Props{ID: "spin-delay-toggle", OnClick: event.Do[button.Click](state.Toggle(delay))}, antgo.Text("切换延迟加载")), spin.New(spin.Props{ID: "spin-delay", Delay: 700, Bind: state.Bind(delay), Description: content.Text("准备数据…")}, spinCard("短暂请求不闪烁加载图标。")))},
		{ID: "spin-percent-demo", Title: "真实进度", Description: "本地模型推动圆环；数字只在内置圆环绘制时限制到 0–100。", Content: spinList(button.New(button.Props{ID: "spin-percent-0", OnClick: event.Do[button.Click](state.Set(percent, float64(0)))}, antgo.Text("0%")), button.New(button.Props{ID: "spin-percent-50", OnClick: event.Do[button.Click](state.Set(percent, float64(50)))}, antgo.Text("50%")), button.New(button.Props{ID: "spin-percent-100", OnClick: event.Do[button.Click](state.Set(percent, float64(100)))}, antgo.Text("100%")), spin.New(spin.Props{ID: "spin-percent", BindPercent: state.Bind(percent)}))},
		{ID: "spin-auto-demo", Title: "自动进度", Description: "每 200ms 按上游阶梯推进，停止后不伪造 100%；重新加载从 0 开始。", Content: spinList(button.New(button.Props{ID: "spin-percent-auto", OnClick: event.Do[button.Click](state.Toggle(auto))}, antgo.Text("切换自动进度")), spin.New(spin.Props{ID: "spin-auto", Bind: state.Bind(auto), AutoPercent: true, Description: content.Text("自动估算进度")}))},
		{ID: "spin-owned-demo", Title: "指示器内容生命周期", Description: "已准备的 Go 控件仅在加载时挂载，隐藏时销毁，重新显示创建新实例。", Content: spinList(button.New(button.Props{ID: "spin-custom-toggle", OnClick: event.Do[button.Click](state.Toggle(custom))}, antgo.Text("切换指示器内容")), spin.New(spin.Props{ID: "spin-custom-owned", Bind: state.Bind(custom), IndicatorStyle: semantic.Style{"width": "240px", "height": "32px"}, RenderIndicator: func(attrs templ.Attributes, _ templ.Component) templ.Component {
			return element.HTML("span")(attrs, input.New(input.Props{ID: "spin-custom-child", DefaultValue: option.Some("指示器草稿"), Attrs: templ.Attributes{"aria-label": "自定义指示器草稿"}}))
		}}))},
		{ID: "spin-custom-demo", Title: "自定义指示器", Description: "原生根渲染器接收 dot class、语义部位和未限制的 percent，按声明准备一次。", Content: spinList(spin.New(spin.Props{ID: "spin-custom", Percent: option.Some(float64(37)), RenderIndicator: func(attrs templ.Attributes, _ templ.Component) templ.Component {
			return element.HTML("span")(attrs, antgo.Text("◌"))
		}, IndicatorStyle: semantic.Style{"font-size": "32px"}, Description: content.Text("自定义原生根")}), spin.New(spin.Props{ID: "spin-fragment", RenderIndicator: element.Fragment(element.HTML("strong")(nil, antgo.Text("同步中")), element.HTML("span")(nil, antgo.Text("…")))}))},
		{ID: "spin-presence-demo", Title: "内容存在性", Description: "null / false / 0 正文仍保留 container；description=0 按原生保留裸文本 0。", Content: spinList(spin.New(spin.Props{ID: "spin-body-null", Body: content.Null()}), spin.New(spin.Props{ID: "spin-body-false", Body: content.Bool(false)}), spin.New(spin.Props{ID: "spin-description-zero", Description: content.Number(0)}))},
		{ID: "spin-provider-demo", Title: "Provider 与语义部位", Description: "root / section / indicator / description / container；空配置整体替换继承。", Content: config.Provider(config.Props{Spin: &config.SpinConfig{Config: semantic.Config{Class: "spin-provider-class", Styles: semantic.Styles{"description": {"font-weight": "600"}}}}}, spinList(spin.New(spin.Props{ID: "spin-provider-item", Description: content.Text("继承加载说明")}), config.Provider(config.Props{Spin: &config.SpinConfig{}}, spin.New(spin.Props{ID: "spin-provider-reset", Description: content.Text("重置配置")}))))},
		{ID: "spin-fullscreen-demo", Title: "全屏加载", Description: "全屏根留在声明位置并显示遮罩；说明内的关闭按钮可用。", Content: spinList(button.New(button.Props{ID: "spin-fullscreen-open", OnClick: event.Do[button.Click](state.Set(fullscreen, true))}, antgo.Text("显示全屏加载")), spin.New(spin.Props{ID: "spin-fullscreen", Fullscreen: true, Bind: state.Bind(fullscreen), Description: content.View(spinList(antgo.Text("正在生成报告"), button.New(button.Props{ID: "spin-fullscreen-close", OnClick: event.Do[button.Click](state.Set(fullscreen, false))}, antgo.Text("关闭加载"))))}))},
		{ID: "spin-region-demo", Title: "Region 身份与回滚", Description: "输入 same / reset / stopped / delayed / delayed-again / numeric / zero / owned / owned-delayed / bad / late / empty；保留对应进度、剩余等待和正文草稿。", Wide: true, Content: spinList(input.New(input.Props{ID: "spin-region-editor", OnChange: region, Attrs: templ.Attributes{"aria-label": "Spin 区域模式"}}), button.New(button.Props{ID: "spin-region-toggle", OnClick: event.Do[button.Click](state.Toggle(regionLoading))}, antgo.Text("切换区域加载")), antgo.Region("spin-region-target", spinRegion("same", regionLoading)), spinMountSource())},
		{ID: "spin-theme-demo", Title: "动态主题", Description: "默认、暗色、紧凑和组件 token 即时更新，加载根保持身份。", Wide: true, Content: config.Provider(config.Props{ID: "spin-theme-scope", Theme: &theme.Config{}}, themePanel("spin-theme-panel", "Spin · 主题", themeButton("spin-theme-default", "默认", config.SetTheme("spin-theme-scope", theme.Config{})), themeButton("spin-theme-dark", "暗色", config.SetTheme("spin-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("spin-theme-compact", "紧凑", config.SetTheme("spin-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})), themeButton("spin-theme-token", "组件 token", config.SetTheme("spin-theme-scope", theme.Config{Components: map[string]theme.Component{"Spin": {Token: theme.Token{"dotSize": 28, "dotSizeSM": 18, "dotSizeLG": 40}}}})), spin.New(spin.Props{ID: "spin-theme-root", Description: content.Text("当前主题的加载态")})))},
	}
}
