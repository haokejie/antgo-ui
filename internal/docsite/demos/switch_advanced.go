package demos

import (
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

const switchResolverName = "go:switch-provider@1"

func SwitchSemanticRegistry() (*semantic.Registry, error) {
	definitions := []semantic.Definition{{Name: switchResolverName, Component: "Switch", Resolve: func(info semantic.Info) semantic.Slots {
		p := info.Props.(switcher.Props)
		color := "#0050b3"
		size := "small"
		if p.Size != switcher.Small {
			color = "#531dab"
			size = "medium"
		}
		status := "off"
		if p.Checked.Or(false) {
			status = "on"
		}
		disabled := "enabled"
		if p.Disabled.Or(false) {
			color = "#8c8c8c"
			disabled = "disabled"
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "provider-function provider-size-" + size + " provider-" + status + " provider-" + disabled, "content": "provider-function-content", "indicator": "provider-function-indicator"}, Styles: semantic.Styles{"root": {"background": color, "outline-offset": "10px"}, "content": {"font-weight": "500"}, "indicator": {"outline-color": color}}}
	}}, skeletonSemanticDefinition(), radioSemanticDefinition(), cardAuditDefinition(), tabsAuditDefinition(), buttonProviderDefinition(), SelectIntegrationDefinition()}
	inputDefinitions, err := inputAuditDefinitions()
	if err != nil {
		return nil, err
	}
	definitions = append(definitions, search70Definitions()...)
	definitions = append(definitions, password72Definitions()...)
	definitions = append(definitions, textarea73Definitions()...)
	definitions = append(definitions, otp74Definitions()...)
	return semantic.NewRegistry(append(definitions, inputDefinitions...)...)
}
func SwitchSemanticReference() (semantic.Ref, error) {
	registry, err := SwitchSemanticRegistry()
	if err != nil {
		return semantic.Ref{}, err
	}
	return registry.Ref(switchResolverName)
}
func switchListeners(binding event.Binding[event.DOMEvent]) event.DOMEvents {
	listeners := event.DOMEvents{}
	for _, name := range []event.DOMType{event.KeyDown, event.KeyUp, event.Focus, event.Blur, event.MouseEnter, event.MouseLeave, "mouseover", "mouseout", event.MouseDown, event.MouseUp, "mousemove", "dblclick", "contextmenu", event.PointerDown, event.PointerUp, "pointerenter", "pointerleave", event.PointerCancel, event.TouchStart, event.TouchEnd, event.TouchCancel, "compositionstart", "compositionend", "paste", "transitionend"} {
		listeners = append(listeners, event.DOMListener{Type: name, Binding: binding})
	}
	listeners = append(listeners, event.DOMListener{Type: event.KeyDown, Binding: binding, Capture: true})
	return listeners
}
func SwitchAdvanced(ref semantic.Ref, dom event.Binding[event.DOMEvent], change event.Binding[switcher.Change], update event.Binding[input.Change]) Scenario {
	shared := state.New("switch-provider-shared", false)
	props := switcher.Props{ID: "switch-function-model", Bind: state.Bind(shared), OnChange: change, Events: switchListeners(dom), Style: semantic.Style{"outline-offset": "13px"}, Styles: semantic.Styles{"root": {"outline-offset": "12px"}}, ClassNames: semantic.ClassNames{"content": "local-static-content"}, ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(switcher.Props)
		opacity := "1"
		if p.Checked.Or(false) {
			opacity = "0.9"
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": "local-function", "content": "local-function-content"}, Styles: semantic.Styles{"content": {"font-weight": "600"}, "root": {"opacity": opacity, "outline-offset": "12.5px"}}}
	}, Attrs: templ.Attributes{"aria-label": "Provider 函数模型开关"}, CheckedChildren: antgo.Text("开"), UncheckedChildren: antgo.Text("关")}
	provider := func(content ...templ.Component) templ.Component {
		return config.Provider(config.Props{ID: "switch-functions", ComponentSize: config.Small, Switch: &semantic.Config{Resolve: ref, ClassNames: semantic.ClassNames{"content": "provider-static-content"}, Style: semantic.Style{"outline-offset": "11px"}}}, content...)
	}
	return Scenario{ID: "switch-functions-demo", Title: "Provider 函数、原生事件与焦点", Description: "注册的纯 Go 语义函数随控件 Props 和布尔状态求值。外部更新恢复 Provider 后重新求值；内层空配置替换整个默认对象。Events 声明原生事件名及同步传播选项，回调接收可序列化快照。", Wide: true, Content: antgo.Group(
		input.New(input.Props{ID: "switch-function-update", OnChange: update, Attrs: templ.Attributes{"aria-label": "外部更新：small、medium、loading、auto、bad"}}),
		provider(switcher.New(props), switcher.New(switcher.Props{ID: "switch-function-mirror", Bind: state.Bind(shared), Attrs: templ.Attributes{"aria-label": "Provider 函数镜像"}}),
			config.Provider(config.Props{ID: "switch-functions-inherit"}, switcher.New(switcher.Props{ID: "switch-function-inherited", Attrs: templ.Attributes{"aria-label": "继承函数"}})),
			config.Provider(config.Props{ID: "switch-functions-empty", Switch: &semantic.Config{}}, switcher.New(switcher.Props{ID: "switch-function-cleared", Attrs: templ.Attributes{"aria-label": "清除函数"}})),
			config.Provider(config.Props{ID: "switch-functions-style-only", Switch: &semantic.Config{Style: semantic.Style{"outline-offset": "21px"}}}, switcher.New(switcher.Props{ID: "switch-function-replaced", Attrs: templ.Attributes{"aria-label": "替换函数"}})),
			antgo.Region("switch-function-editor", SwitchProviderRegion("small", dom)),
		),
		switcher.New(switcher.Props{ID: "switch-events-disabled", Disabled: option.Some(true), Events: switchListeners(dom), OnChange: change, Attrs: templ.Attributes{"aria-label": "禁用事件开关"}}),
		switcher.New(switcher.Props{ID: "switch-events-loading", Loading: true, Events: switchListeners(dom), OnChange: change, Attrs: templ.Attributes{"aria-label": "加载事件开关"}}),
		switcher.New(switcher.Props{ID: "switch-events-prevent", OnChange: change, Events: event.DOMEvents{{Type: event.KeyDown, Binding: dom, PreventDefault: true}}, Attrs: templ.Attributes{"aria-label": "同步阻止按键默认动作"}}),
		input.New(input.Props{ID: "switch-dom-result", ReadOnly: true, Bind: state.Bind(state.New("switch-dom-result", "")), Attrs: templ.Attributes{"aria-label": "原生事件快照"}}),
		button.New(button.Props{Href: "/components/switch?autofocus=enabled"}, antgo.Text("查看自动聚焦")),
	)}
}
func SwitchProviderRegion(mode string, dom event.Binding[event.DOMEvent]) templ.Component {
	size := switcher.Small
	if mode != "small" {
		size = switcher.Medium
	}
	return antgo.Group(switcher.New(switcher.Props{ID: "switch-function-region", Size: size, Loading: mode == "loading", AutoFocus: mode == "auto", Events: switchListeners(dom), Attrs: templ.Attributes{"aria-label": "函数区域开关", "title": mode}}),
		switcher.New(switcher.Props{ID: "switch-function-late", Attrs: templ.Attributes{"aria-label": "区域附加开关", "data-kind": fmt.Sprint(mode)}}))
}
func SwitchFocusDemo(mode string) Scenario {
	return Scenario{ID: "switch-initial-focus-demo", Title: "自动聚焦", Description: "本示例显式启用 AutoFocus；禁用和加载控件不抢占焦点。", Content: switcher.New(switcher.Props{ID: "switch-initial-focus", AutoFocus: true, Loading: mode == "loading", Disabled: option.Some(mode == "disabled"), Attrs: templ.Attributes{"aria-label": "初始聚焦开关"}})}
}
func SwitchTokenDemo() Scenario {
	custom := theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}, Token: theme.Token{"colorPrimary": "#a61d24", "fontSize": 16, "lineWidth": 2}, Components: map[string]theme.Component{"Switch": {Token: theme.Token{"trackHeight": 26, "trackHeightSM": 18, "trackMinWidth": "64px", "trackMinWidthSM": "40px", "handleSize": 20, "handleSizeSM": 12, "trackPadding": 3, "innerMinMargin": 10, "innerMaxMargin": 29, "innerMinMarginSM": 6, "innerMaxMarginSM": 21, "handleBg": "#fffbe6", "handleShadow": "0 1px 3px rgba(0, 0, 0, 0.3)"}}}}
	return Scenario{ID: "switch-token-demo", Title: "组件 token 与组合主题", Description: "动态切换组件 token、dark + compact、RTL 与 Small Loading，复用同一组件实例和状态。", Wide: true, Content: config.Provider(config.Props{ID: "switch-token-scope", Direction: config.RTL}, themePanel("switch-token-panel", "组件 token",
		themeButton("switch-token-custom", "组合与自定义", config.SetTheme("switch-token-scope", custom)), themeButton("switch-token-reset", "重置 token", config.SetTheme("switch-token-scope", theme.Config{})),
		switcher.New(switcher.Props{ID: "switch-token-control", DefaultChecked: option.Some(true), CheckedChildren: antgo.Text("开"), UncheckedChildren: antgo.Text("关"), Attrs: templ.Attributes{"aria-label": "自定义 token"}}),
		switcher.New(switcher.Props{ID: "switch-token-loading", Loading: true, DefaultChecked: option.Some(true), Size: switcher.Small, Attrs: templ.Attributes{"aria-label": "自定义 Small Loading"}}),
	))}
}
