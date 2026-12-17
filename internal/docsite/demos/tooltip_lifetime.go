package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

var tooltipLifetimeA = state.New("tooltip-lifetime-a-open", false)
var tooltipLifetimeB = state.New("tooltip-lifetime-b-open", false)

func TooltipLifetimeMembers(mode string) templ.Component {
	if mode == "empty" {
		return antgo.Text("成员已退出，Provider 仍保留。")
	}
	phase := "p0"
	if mode == "semantic" {
		phase = "p1"
	}
	member := func(id string, model state.Ref[bool], background string) templ.Component {
		p := uniqueProps(id, model)
		p.Key = key.String(id)
		p.Trigger = []string{}
		p.Placement = tooltip.Bottom
		p.Title = content.View(input.New(input.Props{ID: id + "-draft", Key: key.String("draft"), DefaultValue: option.Some("Provider 上下文中的草稿"), Attrs: templ.Attributes{"aria-label": id + " 草稿"}}))
		if mode == "delay" {
			p.MouseEnterDelay = option.Some(0.15)
		}
		p.ResolveSemantic = func(info semantic.Info) semantic.Slots {
			props := info.Props.(tooltip.Props)
			status := "closed"
			if props.Open.Or(false) {
				status = "open"
			}
			styles := semantic.Styles{"container": {"background-color": background, "font-size": "17px", "font-weight": "700"}}
			if mode == "theme" {
				styles = nil
			}
			return semantic.Slots{ClassNames: semantic.ClassNames{"root": id + "-" + status + "-" + phase}, Styles: styles}
		}
		return config.Provider(config.Props{ID: id + "-theme", Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: id + "-vars"}, Token: theme.Token{"fontSize": 22, "colorText": "#654321", "colorBgSpotlight": background}}}, tooltipTrigger(p, id))
	}
	return spinList(member("tooltip-lifetime-a", tooltipLifetimeA, "#335577"), member("tooltip-lifetime-b", tooltipLifetimeB, "#345678"))
}

func TooltipLifetimeOwner(implicit bool, empty bool) templ.Component {
	mode := "initial"
	if empty {
		mode = "empty"
	}
	members := antgo.Region("tooltip-lifetime-members", TooltipLifetimeMembers(mode))
	var provider templ.Component = tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "tooltip-lifetime"}, members)
	if implicit {
		provider = config.Provider(config.Props{ID: "tooltip-lifetime-implicit", Tooltip: &config.TooltipConfig{Unique: option.Some(true)}}, members)
	}
	return element.HTML("div")(templ.Attributes{"id": "tooltip-lifetime-provider-tree"}, provider)
}

func TooltipLifetimeScenario(replace event.Binding[input.Change], implicit bool) Scenario {
	return Scenario{ID: "tooltip-lifetime-demo", Title: "Provider 寿命与请求快照", Description: "显示 A/B 后输入 empty 移除所有成员；Provider 保留共享浮层。输入 initial 重建、semantic 切换新请求样式、delay 检查 150ms 共享延迟。标题输入框使用外层 Provider 主题。", Wide: true, Content: config.Provider(config.Props{ID: "tooltip-lifetime-outer", Theme: &theme.Config{Algorithm: []theme.Algorithm{theme.DefaultAlgorithm}, Token: theme.Token{"fontSize": 14, "colorText": "#123123"}}}, spinList(
		input.New(input.Props{ID: "tooltip-lifetime-mode", OnChange: replace, Attrs: templ.Attributes{"aria-label": "Provider 成员模式"}}),
		button.New(button.Props{ID: "tooltip-lifetime-show-a", OnClick: event.Do[button.Click](state.Set(tooltipLifetimeA, true))}, antgo.Text("显示 A")),
		button.New(button.Props{ID: "tooltip-lifetime-show-b", OnClick: event.Do[button.Click](state.Set(tooltipLifetimeB, true))}, antgo.Text("显示 B")),
		button.New(button.Props{ID: "tooltip-lifetime-hide", OnClick: event.Do[button.Click](state.Set(tooltipLifetimeA, false), state.Set(tooltipLifetimeB, false))}, antgo.Text("隐藏")),
		button.New(button.Props{ID: "tooltip-lifetime-theme", OnClick: event.Do[button.Click](config.SetTheme("tooltip-lifetime-outer", theme.Config{Algorithm: []theme.Algorithm{theme.DefaultAlgorithm}, Token: theme.Token{"fontSize": 20, "colorText": "#0099aa"}}))}, antgo.Text("外层主题 20px")),
		antgo.Region("tooltip-lifetime-owner", TooltipLifetimeOwner(implicit, false)),
	))}
}
