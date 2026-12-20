package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

func flexItems() []templ.Component {
	return []templ.Component{flexItem("1"), flexItem("2"), flexItem("3")}
}

func flexJustifyAudit() templ.Component {
	children := []templ.Component{}
	for _, direction := range []config.Direction{config.LTR, config.RTL} {
		rows := []templ.Component{}
		for _, value := range []string{"flex-start", "flex-end", "start", "end", "center", "space-between", "space-around", "space-evenly", "stretch", "normal", "left", "right"} {
			rows = append(rows, element.HTML("div")(templ.Attributes{"class": "demo-flex-audit-label"}, antgo.Text(string(direction)+" · "+value)), flexExample("flex-justify-"+string(direction)+"-"+value, flex.Props{Justify: value, Style: semantic.Style{"width": "400px", "max-width": "100%"}}))
		}
		children = append(children, config.Provider(config.Props{ID: "flex-audit-" + string(direction), Direction: direction}, rows...))
	}
	for _, vertical := range []bool{false, true} {
		for _, value := range []string{"center", "start", "end", "flex-start", "flex-end", "self-start", "self-end", "baseline", "normal", "stretch"} {
			axis := "horizontal"
			if vertical {
				axis = "vertical"
			}
			children = append(children, element.HTML("div")(templ.Attributes{"class": "demo-flex-audit-label"}, antgo.Text(axis+" · align "+value)), flexExample("flex-align-"+axis+"-"+value, flex.Props{Vertical: option.Some(vertical), Align: value, Style: semantic.Style{"width": "200px", "height": "140px"}}))
		}
	}
	return flexAudit(antgo.Group(children...))
}
func flexExample(id string, props flex.Props) templ.Component {
	props.ID = id
	return flex.New(props, flexItems()...)
}
func FlexRegion(mode string) templ.Component {
	p := flex.Props{ID: "flex-region-target", Gap: "middle", Wrap: true, Attrs: templ.Attributes{"tabindex": 0}, Style: semantic.Style{"padding": "12px", "border": "1px solid var(--ant-color-border)", "border-radius": "8px"}}
	if mode == "column" {
		p.Orientation = flex.Vertical
	}
	if mode == "custom" {
		p.Component = element.HTML("section")
		p.PrefixCls = "paper-flex"
	}
	if mode == "empty" {
		return flex.New(p)
	}
	child := flex.New(p, input.New(input.Props{ID: "flex-region-draft", DefaultValue: option.Some("保留草稿"), Attrs: templ.Attributes{"aria-label": "区域内草稿"}}), switcher.New(switcher.Props{ID: "flex-region-switch", Attrs: templ.Attributes{"aria-label": "区域内开关"}}), flexItem(mode))
	if mode == "local" {
		return config.Provider(config.Props{ID: "flex-region-scope", PrefixCls: "regional", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("LocalFlex"), Key: "local-flex"}}}, child)
	}
	return child
}
func flexTheme(algorithm theme.Algorithm) theme.Config {
	return theme.Config{Algorithm: []theme.Algorithm{algorithm}, CSSVar: &theme.CSSVar{Prefix: option.Some("FlexBrand"), Key: "flex-theme"}, Components: map[string]theme.Component{"Flex": {Token: theme.Token{"paddingLG": 32}}}}
}
func Flex(update event.Binding[input.Change], dom event.Binding[event.DOMEvent]) []Scenario {
	ref := flex.NewRef("flex-custom-root")
	return []Scenario{
		{ID: "flex-basic", Title: "方向与直接子节点", Description: "水平和垂直排列都直接使用子节点，Flex 不额外包裹 item。", Wide: true, Content: antgo.Group(
			flexExample("flex-horizontal", flex.Props{Gap: "small", Class: "demo-flex-line"}),
			flexExample("flex-vertical", flex.Props{Orientation: flex.Vertical, Gap: "small", Class: "demo-flex-column"}),
		)},
		{ID: "flex-wrap-demo", Title: "换行与对齐", Description: "Wrap=true 表示换行；false 不写 nowrap，保留普通 Style 的换行设置。", Wide: true, Content: antgo.Group(
			flexExample("flex-wrap", flex.Props{Wrap: true, Gap: 8, Style: semantic.Style{"width": "100px"}}),
			flexExample("flex-nowrap", flex.Props{Wrap: false, Style: semantic.Style{"flex-wrap": "wrap", "width": "100px", "gap": "8px"}}),
			flexExample("flex-between", flex.Props{Justify: "space-between", Align: "center", Class: "demo-flex-line"}),
			flexExample("flex-align-explicit", flex.Props{Orientation: flex.Vertical, Align: "stretch", Class: "demo-flex-column"}),
			flexExample("flex-wrap-reverse", flex.Props{Wrap: "wrap-reverse", Gap: 8, Style: semantic.Style{"width": "100px"}}),
			flexExample("flex-nowrap-explicit", flex.Props{Wrap: "nowrap", Gap: 8, Style: semantic.Style{"width": "100px"}}),
			flexJustifyAudit(),
		)},
		{ID: "flex-gap-demo", Title: "间距与样式优先级", Description: "预设间距读取 padding token；普通 Style 可覆盖预设，非预设 Gap 与 Flex 则最后覆盖对应 Style。数值与字符串保持区别。", Wide: true, Content: antgo.Group(
			flexExample("flex-gap-small", flex.Props{Gap: "small"}), flexExample("flex-gap-middle", flex.Props{Gap: "middle"}), flexExample("flex-gap-large", flex.Props{Gap: "large"}),
			flexExample("flex-gap-style", flex.Props{Gap: "small", Style: semantic.Style{"gap": "20px"}}),
			flexExample("flex-gap-number", flex.Props{Gap: 12, Flex: 0, Style: semantic.Style{"gap": "20px", "flex": "2"}}),
			flexExample("flex-gap-css", flex.Props{Gap: "1.5em"}),
			flexExample("flex-gap-numeric-string", flex.Props{Gap: "12", Style: semantic.Style{"gap": "20px"}}),
			flexExample("flex-gap-empty-string", flex.Props{Gap: "", Style: semantic.Style{"gap": "20px"}}),
		)},
		{ID: "flex-provider-demo", Title: "配置与方向优先级", Description: "Orientation 优先于 Vertical，再取 Provider。空 Flex 配置整体替换继承对象；theme.inherit=false 不清除通用配置。", Wide: true, Content: config.Provider(config.Props{ID: "flex-parent", Flex: &config.FlexConfig{Vertical: option.Some(true), Class: "flex-parent-class", Style: semantic.Style{"gap": "6px"}}},
			flexExample("flex-inherited", flex.Props{}), flexExample("flex-local-false", flex.Props{Vertical: option.Some(false)}),
			flexExample("flex-orientation", flex.Props{Orientation: flex.Horizontal, Vertical: option.Some(true)}),
			config.Provider(config.Props{ID: "flex-empty-provider", Flex: &config.FlexConfig{}}, flexExample("flex-provider-reset", flex.Props{})),
			config.Provider(config.Props{ID: "flex-token-reset", Theme: &theme.Config{Inherit: option.Some(false)}}, flexExample("flex-provider-inherit-false", flex.Props{})),
		)},
		{ID: "flex-inherit-demo", Title: "保留宿主字体与原生元素", Description: "Flex 不附加字体 reset。局部主题不会覆盖宿主字体，button 等原生根元素保留自己的 UA 字体和盒模型。", Wide: true, Content: flexInheritance()},
		{ID: "flex-empty-demo", Title: "空内容与真实 DOM", Description: "空 DOM 使用 :empty 隐藏；空格文本仍是节点。Style.display 可以显式覆盖隐藏规则。", Content: antgo.Group(
			flex.New(flex.Props{ID: "flex-empty"}), flex.New(flex.Props{ID: "flex-space"}, antgo.Text(" ")),
			flex.New(flex.Props{ID: "flex-zero"}, antgo.Text("0")), flex.New(flex.Props{ID: "flex-empty-visible", Style: semantic.Style{"display": "flex", "height": "20px", "border": "1px dashed var(--ant-color-border)"}}),
		)},
		{ID: "flex-native-demo", Title: "自定义根、Ref 与原生事件", Description: "Go/templ 根接收完整 attrs 和惰性 children；Ref 指向实际 article。事件快照包含目标与当前根，销毁时清理监听器。", Wide: true, Content: antgo.Group(
			flex.New(flex.Props{Ref: ref, Component: flexArticle, Gap: "small", Events: event.DOMEvents{{Type: event.DOMType("click"), Binding: dom}, {Type: event.Focus, Binding: dom}}, Attrs: templ.Attributes{"tabindex": 0, "role": "region", "aria-label": "自定义 Flex 根", "title": "Flex article"}}, flexNativeChild()),
			themeButton("flex-ref-focus", "聚焦根元素", ref.Focus()), themeButton("flex-ref-blur", "移出焦点", ref.Blur()),
			input.New(input.Props{ID: "flex-dom-result", ReadOnly: true, Bind: state.Bind(state.New("flex-dom-result", "")), Attrs: templ.Attributes{"aria-label": "Flex 原生事件快照"}}),
		)},
		{ID: "flex-rtl-demo", Title: "RTL 与物理对齐", Description: "方向沿 ConfigProvider 传递，逻辑 start/end 随 RTL 排列，left/right 仍取物理方向。", Wide: true, Content: config.Provider(config.Props{ID: "flex-rtl-scope", Direction: config.RTL}, flexExample("flex-rtl", flex.Props{Justify: "start", Gap: "small", Class: "demo-flex-line"}), flexExample("flex-rtl-left", flex.Props{Justify: "left", Class: "demo-flex-line"}))},
		{ID: "flex-theme-demo", Title: "动态主题与区域更新", Description: "间距随真实变量更新，组件覆盖与相邻作用域隔离。输入 column/custom/local/empty 更新容器，稳定子组件保留草稿与状态。", Wide: true, Content: config.Provider(config.Props{ID: "flex-dynamic-scope", Theme: func() *theme.Config { v := flexTheme(theme.DefaultAlgorithm); return &v }()}, themePanel("flex-theme-panel", "Flex · 主题与内容",
			themeButton("flex-theme-default", "默认", config.SetTheme("flex-dynamic-scope", flexTheme(theme.DefaultAlgorithm))), themeButton("flex-theme-dark", "暗色", config.SetTheme("flex-dynamic-scope", flexTheme(theme.DarkAlgorithm))), themeButton("flex-theme-compact", "紧凑", config.SetTheme("flex-dynamic-scope", flexTheme(theme.CompactAlgorithm))),
			themeButton("flex-theme-token", "组件间距 24", config.SetToken(config.TokenTarget{Scope: "flex-dynamic-scope", Component: "Flex", Name: "padding"}, 24)),
			flexExample("flex-themed", flex.Props{Gap: "middle", Class: "demo-flex-line"}),
			flexExample("flex-themed-large", flex.Props{Gap: "large", Class: "demo-flex-line"}),
			config.Provider(config.Props{ID: "flex-isolated-theme", Theme: &theme.Config{Inherit: option.Some(false)}}, flexExample("flex-themed-isolated", flex.Props{Gap: "middle", Class: "demo-flex-line"})),
			input.New(input.Props{ID: "flex-editor", OnChange: update, Placeholder: "column / custom / local / empty", Attrs: templ.Attributes{"aria-label": "Flex 区域模式"}}), antgo.Region("flex-editor-region", FlexRegion("默认")),
		))},
	}
}
