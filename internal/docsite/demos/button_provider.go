package demos

import (
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

const buttonProviderResolver = "go:button-provider@1"

func buttonProviderDefinition() semantic.Definition {
	return semantic.Definition{Name: buttonProviderResolver, Component: "Button", Resolve: func(info semantic.Info) semantic.Slots {
		p := info.Props.(button.Props)
		size := p.Size
		if size == "" {
			size = "unset"
		}
		name := fmt.Sprintf("provider78-%s-%s-%s-%s-%t-%t", p.Color, p.Variant, p.Shape, size, p.Disabled.Or(false), p.Loading.Active)
		weight := "500"
		if p.Disabled.Or(false) {
			weight = "600"
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": name, "icon": "provider78-icon", "content": "provider78-content"}, Styles: semantic.Styles{"root": {"font-weight": weight}, "icon": {"opacity": "0.7"}, "content": {"letter-spacing": "0.2px"}}}
	}}
}

func ButtonProvider(refreshed event.Binding[button.Click]) ([]Scenario, error) {
	registry, err := SwitchSemanticRegistry()
	if err != nil {
		return nil, err
	}
	ref, err := registry.Ref(buttonProviderResolver)
	if err != nil {
		return nil, err
	}
	disabled := state.New("button-provider-disabled", false)
	defaults := &config.ButtonConfig{Color: "purple", Variant: button.Filled, Shape: button.Round, AutoInsertSpace: option.Some(false), LoadingIcon: providerIcon("reload")}
	variants := []templ.Component{}
	for _, item := range []struct {
		id    string
		props button.Props
	}{
		{"default", button.Props{}}, {"color-only", button.Props{Color: "danger"}}, {"variant-only", button.Props{Variant: button.Outlined}},
		{"solid", button.Props{Variant: button.Solid}}, {"primary", button.Props{Type: button.Primary}}, {"explicit-default", button.Props{Type: button.Default}},
		{"danger", button.Props{Danger: true}}, {"pair", button.Props{Color: "danger", Variant: button.Outlined}},
		{"ghost", button.Props{Ghost: true, Color: "danger", Variant: button.Solid}}, {"square", button.Props{Shape: button.Square}},
		{"space", button.Props{AutoInsertSpace: option.Some(true)}},
		{"loading", button.Props{Loading: button.LoadingConfig{Active: true}}},
		{"loading-local", button.Props{Loading: button.LoadingConfig{Active: true, Icon: antgo.Text("LOCAL")}}},
	} {
		item.props.ID = "btn78-" + item.id
		variants = append(variants, button.New(item.props, antgo.Text("保存")))
	}
	variants = append(variants, config.Provider(config.Props{Button: &config.ButtonConfig{}}, button.New(button.Props{ID: "btn78-reset"}, antgo.Text("保存"))))
	variants = append(variants, config.Provider(config.Props{Button: &config.ButtonConfig{Styles: semantic.Styles{"root": {"background": "red"}, "icon": {"border": "2px solid red"}, "content": {"font": "italic 700 20px serif"}}}}, button.New(button.Props{ID: "btn78-clear-parts", Icon: icons.InfoCircleOutlined(), Styles: semantic.Styles{"root": {"background-color": ""}, "icon": {"border-left-color": ""}, "content": {"font-weight": ""}}}, antgo.Text("Clear"))))
	result := []Scenario{{ID: "button-provider-defaults", Title: "Provider 默认值与局部覆盖", Description: "Provider 同时提供颜色、外观、形状、中文间距与加载图标。局部参数按优先级覆盖；空对象整体恢复默认。", Wide: true, Content: config.Provider(config.Props{ID: "btn78-default-scope", Button: defaults}, antgo.Group(variants...))}}
	callbackDefaults := &config.ButtonConfig{Resolve: ref, Color: "purple", Variant: button.Filled, Shape: button.Round, LoadingIcon: providerIcon("reload"), Styles: semantic.Styles{"root": {"padding": "12px", "border-color": "red"}}}
	clear := semantic.Styles{"root": {"padding-left": "", "border-top-color": ""}}
	result = append(result, Scenario{ID: "button-provider-callback", Title: "语义回调与样式清除", Description: "纯 Go 回调接收合并后的 Props；禁用和延迟 loading 在浏览器选择预备结果。空样式值通过 CSSOM 清除继承的 shorthand/longhand 声明。", Wide: true, Content: antgo.Group(
		button.New(button.Props{ID: "btn78-variant-filled", OnClick: event.Do[button.Click](config.SetVariant("btn78-live-scope", config.Filled))}, antgo.Text("填充搜索外观")),
		button.New(button.Props{ID: "btn78-variant-reset", OnClick: event.Do[button.Click](config.SetVariant("btn78-live-scope", ""))}, antgo.Text("恢复搜索外观")),
		button.New(button.Props{ID: "btn78-toggle", OnClick: event.Do[button.Click](state.Toggle(disabled))}, antgo.Text("切换禁用")),
		config.Provider(config.Props{ID: "btn78-live-scope", Button: callbackDefaults},
			button.New(button.Props{ID: "btn78-live", DisabledWhen: state.Truth(disabled), Styles: clear, ResolveSemantic: func(info semantic.Info) semantic.Slots {
				p := info.Props.(button.Props)
				return semantic.Slots{ClassNames: semantic.ClassNames{"root": fmt.Sprintf("local78-%t", p.Disabled.Or(false))}, Styles: semantic.Styles{"root": {"outline-offset": "2px"}}}
			}}, antgo.Text("实时状态")),
			button.New(button.Props{ID: "btn78-delayed", Loading: button.LoadingConfig{Active: true, Delay: 1200}}, antgo.Text("延迟加载")),
			input.Search(input.SearchProps{Props: input.Props{ID: "btn78-false-search"}}),
			config.Provider(config.Props{Button: &config.ButtonConfig{Resolve: ref, Variant: button.Solid}}, input.Search(input.SearchProps{Props: input.Props{ID: "btn78-solid-search"}})),
			input.Search(input.SearchProps{Props: input.Props{ID: "btn78-search", DisabledWhen: state.Truth(disabled), Styles: semantic.Styles{"button.root": {"padding-left": "", "border-top-color": ""}}}, EnterButton: true}),
			input.Search(input.SearchProps{Props: input.Props{ID: "btn78-clone-search"}, EnterButton: button.New(button.Props{ID: "btn78-clone", Styles: clear}, antgo.Text("克隆"))}),
			antgo.Region("button-provider-region", ButtonProviderTarget()),
			button.New(button.Props{ID: "btn78-refresh", OnClick: refreshed}, antgo.Text("更新区域")),
		),
	)})
	for _, mode := range []string{"dark", "compact", "dark-compact", "custom", "rtl"} {
		settings := config.Props{ID: "btn78-theme-" + mode, Button: callbackDefaults}
		switch mode {
		case "dark":
			settings.Theme = &theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}}
		case "compact":
			settings.Theme = &theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}}
		case "dark-compact":
			settings.Theme = &theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}}
		case "custom":
			settings.Theme = &theme.Config{Token: theme.Token{"colorPrimary": "#8752b8", "controlHeight": 36}}
		case "rtl":
			settings.Direction = config.RTL
		}
		result = append(result, Scenario{ID: "button-provider-" + mode, Title: "Provider · " + mode, Description: "相同默认值与语义回调在局部主题中独立求值。", Content: config.Provider(settings, themePanel("btn78-panel-"+mode, "Button · "+mode, element.New("div", element.Props{Style: semantic.Style{"display": "flex", "gap": "8px", "flex-wrap": "wrap"}}, button.New(button.Props{ID: "btn78-theme-" + mode + "-button"}, antgo.Text("保存")), button.New(button.Props{ID: "btn78-theme-" + mode + "-disabled", Disabled: option.Some(true)}, antgo.Text("禁用")))))})
	}
	return result, nil
}

func ButtonProviderTarget() templ.Component {
	return button.New(button.Props{ID: "btn78-region", Loading: button.LoadingConfig{Active: true, Delay: 300}}, antgo.Text("区域按钮"))
}
