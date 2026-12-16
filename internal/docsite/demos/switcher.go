package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

type SwitchValues struct {
	Enabled    bool `json:"enabled"`
	Normalized bool `json:"normalized"`
}

func Switches(change, click event.Binding[switcher.Change], update event.Binding[input.Change], finish event.Binding[form.Submit[SwitchValues]]) []Scenario {
	shared := state.New("switch-shared", false)
	disabled := state.New("switch-disabled", false)
	ref := switcher.NewRef("switch-model")
	formRef := form.NewRef("switch-form", option.Some(SwitchValues{}))
	labeled := func(id string, checked bool, size switcher.Size, loading, disabled bool) templ.Component {
		return switcher.New(switcher.Props{ID: id, DefaultChecked: option.Some(checked), Size: size, Loading: loading, Disabled: option.Some(disabled), Attrs: templ.Attributes{"aria-label": id}, CheckedChildren: antgo.Text("开启"), UncheckedChildren: antgo.Text("关闭")})
	}
	return []Scenario{
		{ID: "switch-variants", Title: "尺寸、文字与加载", Description: "默认、Small、受控、非受控、双向模型、加载与禁用。左右键始终映射 false/true，同值按键也会触发 OnChange；Enter 和 Space 使用原生按钮激活。按固定上游，关闭过渡仍保留 Loading 与波纹动画。", Wide: true, Content: config.Provider(config.Props{ID: "switch-theme"}, themePanel("switch-panel", "Switch",
			themeButton("switch-default", "默认", config.SetTheme("switch-theme", theme.Config{})), themeButton("switch-no-motion", "关闭过渡", config.SetTheme("switch-theme", theme.Config{Token: theme.Token{"motion": false}})), themeButton("switch-dark", "暗色", config.SetTheme("switch-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("switch-compact", "紧凑", config.SetTheme("switch-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
			labeled("switch-off", false, "", false, false), labeled("switch-on", true, "", false, false), labeled("switch-small-off", false, switcher.Small, false, false), labeled("switch-small-on", true, switcher.Small, false, false),
			labeled("switch-loading", false, "", true, false), labeled("switch-small-loading", true, switcher.Small, true, false), labeled("switch-disabled-on", true, "", false, true), labeled("switch-disabled-off", false, "", false, true),
			switcher.New(switcher.Props{ID: "switch-empty", Attrs: templ.Attributes{"aria-label": "无文字开关"}}),
			switcher.New(switcher.Props{ID: "switch-static", Checked: option.Some(false), Value: option.Some(true), DefaultChecked: option.Some(true), OnChange: change, OnClick: click, Attrs: templ.Attributes{"aria-label": "静态受控"}}),
			switcher.New(switcher.Props{ID: "switch-default-alias", DefaultChecked: option.Some(false), DefaultValue: option.Some(true), Attrs: templ.Attributes{"aria-label": "默认别名优先级"}}),
			switcher.New(switcher.Props{Ref: ref, Style: semantic.Style{"border-color": "#e74c3c"}, Bind: state.Bind(shared), DisabledWhen: state.Truth(disabled), OnChange: change, OnClick: click, ResolveSemantic: func(info semantic.Info) semantic.Slots {
				p := info.Props.(switcher.Props)
				color := "#64748b"
				if p.Checked.Or(false) {
					color = "#2563eb"
				}
				if p.Disabled.Or(false) {
					color = "#94a3b8"
				}
				return semantic.Slots{ClassNames: semantic.ClassNames{"root": "switch-resolved"}, Styles: semantic.Styles{"indicator": {"outline": "2px solid " + color}}}
			}, Attrs: templ.Attributes{"aria-label": "模型开关"}}),
			switcher.New(switcher.Props{ID: "switch-model:wave", Style: semantic.Style{"outline-offset": "6px", "background": "#237804"}, Attrs: templ.Attributes{"aria-label": "独立样式开关"}}),
			switcher.New(switcher.Props{ID: "switch-mirror", Bind: state.Bind(shared), Attrs: templ.Attributes{"aria-label": "模型镜像"}}),
			button.New(button.Props{ID: "switch-toggle-disabled", OnClick: event.Do[button.Click](state.Toggle(disabled))}, antgo.Text("切换禁用")),
			button.New(button.Props{ID: "switch-focus", OnClick: event.Do[button.Click](ref.Focus())}, antgo.Text("聚焦开关")), button.New(button.Props{ID: "switch-blur", OnClick: event.Do[button.Click](ref.Blur())}, antgo.Text("移除焦点")),
			input.New(input.Props{ID: "switch-change", ReadOnly: true, Bind: state.Bind(state.New("switch-change", "")), Attrs: templ.Attributes{"aria-label": "Change 事件"}}), input.New(input.Props{ID: "switch-click", ReadOnly: true, Bind: state.Bind(state.New("switch-click", "")), Attrs: templ.Attributes{"aria-label": "Click 事件"}}),
		))},
		{ID: "switch-configuration", Title: "继承、RTL 与语义样式", Description: "显式 Disabled=false 覆盖 Provider；Loading 始终禁用。语义 root、content、indicator 类名和 CSS 属性以页面 nonce 样式表输出，样式随实例卸载与恢复。", Wide: true, Content: config.Provider(config.Props{ID: "switch-config", PrefixCls: "demo", ComponentSize: config.Small, ComponentDisabled: option.Some(true), Direction: config.RTL, Switch: &semantic.Config{Class: "switch-provider", ClassNames: semantic.ClassNames{"content": "switch-provider-content"}, Style: semantic.Style{"outline-offset": "3px"}, Styles: semantic.Styles{"indicator": {"border-radius": "8px"}, "root": {"outline-offset": "2px"}}}},
			switcher.New(switcher.Props{ID: "switch-inherited", Attrs: templ.Attributes{"aria-label": "继承禁用"}}),
			switcher.New(switcher.Props{ID: "switch-override", Disabled: option.Some(false), DefaultChecked: option.Some(true), ClassNames: semantic.ClassNames{"content": "switch-local-content"}, Styles: semantic.Styles{"root": {"outline-offset": "4px"}, "content": {"font-weight": "600"}}, Style: semantic.Style{"outline-offset": "5px"}, CheckedChildren: antgo.Text("开"), UncheckedChildren: antgo.Text("关"), Attrs: templ.Attributes{"aria-label": "RTL 显式启用"}}),
			switcher.New(switcher.Props{ID: "switch-loading-override", Disabled: option.Some(false), Loading: true, Attrs: templ.Attributes{"aria-label": "加载强制禁用"}}),
		)},
		{ID: "switch-form-demo", Title: "Form 布尔字段", Description: "命名 Item 自动绑定 checked。同步 normalize、字段元信息、校验和 Reset 共用 Form 所有权；normalize 后 UI 与原始事件提议值可不同。", Wide: true, Content: form.New(form.Props[SwitchValues]{Ref: formRef, Layout: "vertical", OnFinish: finish},
			form.Item(form.ItemProps{Name: form.Path("enabled"), Label: "接收通知"}, switcher.New(switcher.Props{ID: "switch-form-enabled", OnChange: change})),
			form.Item(form.ItemProps{Name: form.Path("normalized"), Label: "强制保持关闭", NormalizeExpr: expr.Literal(false)}, switcher.New(switcher.Props{ID: "switch-form-normalized", OnChange: change})),
			button.New(button.Props{ID: "switch-form-submit", HTMLType: button.Submit}, antgo.Text("提交")), button.New(button.Props{ID: "switch-form-reset", OnClick: event.Do[button.Click](formRef.ResetFields(nil))}, antgo.Text("重置")),
			input.New(input.Props{ID: "switch-form-reply", ReadOnly: true, Bind: state.Bind(state.New("switch-form-reply", "")), Attrs: templ.Attributes{"aria-label": "表单结果"}}),
		)},
		{ID: "switch-region", Title: "局部更新与清理", Description: "稳定 ID 的非受控状态可保留；新受控配置优先，显式 reset 恢复默认值。只替换当前 Region，不重挂模型镜像。", Wide: true, Content: antgo.Group(input.New(input.Props{ID: "switch-update", OnChange: update, Attrs: templ.Attributes{"aria-label": "更新模式：initial、controlled、reset"}}), antgo.Region("switch-editor", SwitchRegion("initial")))},
	}
}
func SwitchRegion(mode string) templ.Component {
	p := switcher.Props{ID: "switch-region-control", DefaultChecked: option.Some(false), Style: semantic.Style{"outline-offset": "7px"}, Attrs: templ.Attributes{"aria-label": "局部开关"}}
	if mode == "controlled" {
		p.Checked = option.Some(true)
	}
	return config.Provider(config.Props{ID: "switch-region-config", Switch: &semantic.Config{ClassNames: semantic.ClassNames{"root": "switch-region-provider"}}}, switcher.New(p))
}
