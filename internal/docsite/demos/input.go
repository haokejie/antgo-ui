package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"

	"github.com/a-h/templ"
)

func inputDemoSemantic(info semantic.Info) semantic.Slots {
	p := info.Props.(input.Props)
	color, name := "var(--ant-color-primary)", "enabled"
	if p.Disabled.Or(false) {
		color, name = "var(--ant-color-text-disabled)", "disabled"
	}
	return semantic.Slots{ClassNames: semantic.ClassNames{"root": "input-demo-" + name, "input": "input-demo-native"}, Styles: semantic.Styles{"root": {"outline-color": color}, "input": {"letter-spacing": "0.3px"}, "prefix": {"color": color}, "suffix": {"color": "var(--ant-color-text-secondary)"}, "clear": {"color": color}, "count": {"font-size": "12px"}}}
}

func InputRegionBody(mode, id string) templ.Component {
	p := input.Props{ID: id, DefaultValue: option.Some("同一输入身份的草稿"), Placeholder: "输入后替换结构", ResolveSemantic: inputDemoSemantic, Attrs: templ.Attributes{"aria-label": id, "data-mode": mode}}
	if mode == "affix" || mode == "semantic" || mode == "count" || mode == "bad" {
		p.Prefix = content.Text("P")
		p.AllowClear = true
	}
	if mode == "count" {
		p.ShowCount = true
		p.MaxLength = option.Some(30)
	}
	if mode == "semantic" {
		p.Styles = semantic.Styles{"root": {"border-radius": "16px"}, "input": {"color": "var(--ant-color-primary)", "font-weight": "600"}}
	}
	if mode == "controlled" {
		p.Value = option.Some("服务端受控值")
		p.DefaultValue = option.Value[string]{}
	}
	if mode == "bad" {
		p.Styles = semantic.Styles{"unknown": {"color": "red"}}
	}
	return input.New(p)
}

func InputUniqueBody(mode string) templ.Component {
	return tooltip.New(tooltip.Props{ID: "input-unique-trigger", Trigger: []string{"click"}, Title: content.View(config.Provider(config.Props{Theme: &theme.Config{Token: theme.Token{"fontSize": 13}}}, InputRegionBody(mode, "input-unique-value"))), Color: option.Some("var(--ant-color-bg-container)"), Styles: semantic.Styles{"container": {"color": "var(--ant-color-text)", "width": "240px"}}}, button.New(button.Props{}, antgo.Text("打开共享输入浮层")))
}

type inputDemoValues struct {
	Draft string `json:"draft"`
}

func Inputs(update event.Binding[input.Change], cleared event.Binding[input.Clear]) []Scenario {
	disabled := state.New("input-semantic-disabled", false)
	ref := form.NewRef("input-field-form", option.Some(inputDemoValues{Draft: "Form 草稿"}))
	row := func(children ...templ.Component) templ.Component {
		return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 12, Style: semantic.Style{"width": "100%", "min-width": "0"}}, children...)
	}
	registry, err := SwitchSemanticRegistry()
	if err != nil {
		panic(err)
	}
	providerRef, err := registry.Ref("go:input-demo@1")
	if err != nil {
		panic(err)
	}
	preview := row(
		inputTempl(),
		input.New(input.Props{ID: "input-bare", Placeholder: "原生 input 根", DefaultValue: option.Some("Bare input"), Attrs: templ.Attributes{"aria-label": "裸输入"}}),
		input.New(input.Props{ID: "input-affix", Prefix: content.Text("@"), Suffix: content.Text(".com"), DefaultValue: option.Some("antgo"), AllowClear: true, Attrs: templ.Attributes{"aria-label": "前后缀输入"}}),
		input.New(input.Props{ID: "input-count", ShowCount: true, MaxLength: option.Some(20), DefaultValue: option.Some("A😀B"), AllowClear: true, OnClear: cleared, Attrs: templ.Attributes{"aria-label": "字符计数输入"}}),
		input.New(input.Props{ID: "input-clear-result", Bind: state.Bind(state.New("input-clear-result", "尚未清除")), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "清除回调结果"}}),
	)
	semanticPreview := config.Provider(config.Props{ID: "input-semantic-scope", Input: &config.InputConfig{Config: semantic.Config{Resolve: providerRef, Class: "input-provider", Styles: semantic.Styles{"root": {"border-radius": "10px"}}}, AutoComplete: option.Some("email"), AllowClear: true}}, row(
		checkbox.New(checkbox.Props{ID: "input-toggle-disabled", Bind: state.Bind(disabled)}, antgo.Text("禁用输入")),
		input.New(input.Props{ID: "input-semantic", Prefix: content.Text("P"), Suffix: content.Text("S"), ShowCount: true, MaxLength: option.Some(30), DisabledWhen: state.Truth(disabled), DefaultValue: option.Some("语义样式保留节点"), ClassNames: semantic.ClassNames{"prefix": "input-local-prefix", "count": "input-local-count"}, Style: semantic.Style{"width": "100%"}, Styles: semantic.Styles{"input": {"font-weight": "500"}, "clear": {"width": "20px", "height": "20px"}}, Attrs: templ.Attributes{"aria-label": "六个语义部位"}}),
		input.New(input.Props{ID: "input-clear-class", DefaultValue: option.Some("语义类保留隐藏清除按钮"), AllowClear: true, ShowCount: true, DisabledWhen: state.Truth(disabled), ClassNames: semantic.ClassNames{"clear": "ant-input-clear-icon-hidden", "count": "ant-input-show-count-has-suffix"}, Attrs: templ.Attributes{"aria-label": "原生语义类合并"}}),
		config.Provider(config.Props{Input: &config.InputConfig{}}, input.New(input.Props{ID: "input-empty-default", Placeholder: "空对象重置 Provider Input 默认值", Attrs: templ.Attributes{"aria-label": "清空组件默认配置"}})),
	))
	buttons := []templ.Component{}
	for _, v := range []config.Variant{config.Outlined, config.Borderless, config.Filled, config.Underlined} {
		buttons = append(buttons, button.New(button.Props{ID: "input-variant-" + string(v), OnClick: event.Do[button.Click](config.SetVariant("input-variant-scope", v))}, antgo.Text(string(v))))
	}
	variantPreview := config.Provider(config.Props{ID: "input-variant-scope"}, row(flex.New(flex.Props{Wrap: true, Gap: 8}, buttons...), input.New(input.Props{ID: "input-live-bare", DefaultValue: option.Some("Bare 草稿保留"), Attrs: templ.Attributes{"aria-label": "外观切换裸输入"}}), input.New(input.Props{ID: "input-live-affix", Prefix: content.Text("P"), AllowClear: true, DefaultValue: option.Some("Affix 草稿保留"), Attrs: templ.Attributes{"aria-label": "外观切换前缀输入"}})))
	field := form.New(form.Props[inputDemoValues]{Ref: ref, Variant: config.Filled}, form.Item(form.ItemProps{Name: form.Path("draft"), Label: "输入内容", HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusWarning)}, input.New(input.Props{ID: "input-field", Suffix: content.Text("反馈"), AllowClear: true, ShowCount: true, Status: "error", Attrs: templ.Attributes{"aria-label": "Form 输入反馈"}})))
	region := row(input.New(input.Props{ID: "input-region-mode", DefaultValue: option.Some("bare"), OnChange: update, Placeholder: "bare / affix / semantic / count / controlled / reset / bad", Attrs: templ.Attributes{"aria-label": "区域模式"}}), antgo.Region("input-value-region", InputRegionBody("bare", "input-region-value")), tooltip.UniqueProvider(tooltip.UniqueOptions{ID: "input-unique-provider"}, antgo.Region("input-unique-region", InputUniqueBody("bare"))))
	return []Scenario{
		{ID: "input-structure-demo", Title: "原生输入、前后缀与清除", Description: "无装饰时 input 自身是根；需要装饰才增加 affix wrapper。ShowCount 按 UTF-16 计数，清除回调在值变更通知后发生。", Wide: true, Content: preview},
		{ID: "input-semantic-demo", Title: "六个语义部位与默认配置", Description: "root、input、prefix、suffix、clear、count 各自接收 class 与样式。禁用条件在本地选择 SSR 预备的语义状态，保留原输入。内层空 Input 配置整体替换父默认对象。", Wide: true, Content: semanticPreview},
		{ID: "input-variant-demo", Title: "同一节点切换四种外观", Description: "全局和 Form 原始外观沿现有配置解析。切换 outlined、borderless、filled、underlined 时保留草稿、焦点和选区。", Wide: true, Content: variantPreview},
		{ID: "input-form-demo", Title: "Form 状态与反馈", Description: "显式 Input Status 控制视觉，Form 仍保留独立反馈与字段所有权；不创建第二份值仓库。", Wide: true, Content: field},
		{ID: "input-region-demo", Title: "结构变化与区域恢复", Description: "模式切换通过真实 HTTP Region 更新普通输入和共享浮层；稳定控件身份保留未受控草稿。bad 用于演示错误响应保留原区域，reset 明确恢复初值。", Wide: true, Content: region},
	}
}
