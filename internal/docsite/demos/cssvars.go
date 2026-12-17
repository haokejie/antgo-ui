package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
)

func cssvarConfig(prefix, key string, algorithms ...theme.Algorithm) theme.Config {
	return theme.Config{
		CSSVar:    &theme.CSSVar{Prefix: option.Some(prefix), Key: key},
		Algorithm: algorithms,
		Token:     theme.Token{"colorPrimary": "#722ed1"},
		Components: map[string]theme.Component{
			"Switch": {Token: theme.Token{"trackHeight": 28, "handleSize": 24, "trackMinWidth": 56}},
		},
	}
}

func CSSVarRegion(mode string) templ.Component {
	child := switcher.New(switcher.Props{ID: "cssvar-region-switch", Attrs: templ.Attributes{"aria-label": "区域命名空间", "title": mode}})
	if mode == "local" {
		return config.Provider(config.Props{ID: "cssvar-added", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("local"), Key: "local-theme"}}}, child)
	}
	return child
}

type CSSVarStatusValues struct {
	Value string `json:"value"`
}

func CSSVars(update event.Binding[input.Change]) []Scenario {
	messageRef := message.NewRef("cssvar-message-holder")
	statusForm := form.NewRef("cssvar-status-form", option.Some(CSSVarStatusValues{Value: "ok"}))
	scoped := Scenario{ID: "cssvar-namespaces", Title: "变量前缀与主题隔离", Description: "公开 CSS 变量直接驱动控件。两个命名空间各自更新；切换 key 和算法保留开关、输入与焦点。透明配置继承父 key，显式空主题生成独立 key。", Wide: true, Content: config.Provider(config.Props{ID: "cssvar-a", Theme: func() *theme.Config { v := cssvarConfig("MyBrand", "brand-theme"); return &v }()}, themePanel("cssvar-panel", "MyBrand · 独立主题",
		themeButton("cssvar-default", "默认", config.SetTheme("cssvar-a", cssvarConfig("MyBrand", "brand-theme"))),
		themeButton("cssvar-dark", "暗色与新 key", config.SetTheme("cssvar-a", cssvarConfig("SkyBrand", "night-theme", theme.DarkAlgorithm))),
		themeButton("cssvar-compact", "紧凑", config.SetTheme("cssvar-a", cssvarConfig("MyBrand", "brand-theme", theme.CompactAlgorithm))),
		switcher.New(switcher.Props{ID: "cssvar-switch", DefaultChecked: option.Some(true), Attrs: templ.Attributes{"aria-label": "命名空间开关"}}),
		switcher.New(switcher.Props{ID: "cssvar-user-switch", Class: "brand-theme caller-switch", RootClass: "brand-theme root-owner", ClassNames: semantic.ClassNames{"root": "brand-theme semantic-owner"}, Attrs: templ.Attributes{"aria-label": "保留调用者开关类"}}),
		input.New(input.Props{ID: "cssvar-input", Class: "brand-theme consumer-input", DefaultValue: option.Some("命名空间草稿"), Attrs: templ.Attributes{"aria-label": "命名空间草稿"}}),
		checkbox.New(checkbox.Props{ID: "cssvar-check", Class: "brand-theme consumer-check"}, antgo.Text("保留选择")),
		message.NewHolder(message.HolderProps{Ref: messageRef}), themeButton("cssvar-message", "显示消息", messageRef.Success("消息沿创建者命名空间")),
		button.New(button.Props{ID: "cssvar-user-class", Class: "brand-theme consumer-button", ClassNames: button.Semantic{Root: "brand-theme consumer-semantic"}}, antgo.Text("保留自定义类")),
		themeButton("cssvar-materialize", "创建空主题", config.SetTheme("cssvar-implicit", theme.Config{})),
		config.Provider(config.Props{ID: "cssvar-implicit", PrefixCls: "custom"}, switcher.New(switcher.Props{ID: "cssvar-inherited", Attrs: templ.Attributes{"aria-label": "透明配置继承父 key"}}), config.Provider(config.Props{ID: "cssvar-implicit-leaf"}, switcher.New(switcher.Props{ID: "cssvar-inherited-leaf", Attrs: templ.Attributes{"aria-label": "透明叶子继承 key"}}))),
		config.Provider(config.Props{ID: "cssvar-empty", Theme: &theme.Config{}}, switcher.New(switcher.Props{ID: "cssvar-fresh", Attrs: templ.Attributes{"aria-label": "显式空主题新 key"}})),
		config.Provider(config.Props{ID: "cssvar-isolated", Theme: &theme.Config{Inherit: option.Some(false)}}, switcher.New(switcher.Props{ID: "cssvar-reset", Attrs: templ.Attributes{"aria-label": "独立 token 继承前缀"}})),
		input.New(input.Props{ID: "cssvar-update", OnChange: update, Placeholder: "local / inherited", Attrs: templ.Attributes{"aria-label": "更新命名空间区域"}}),
		antgo.Region("cssvar-editor", CSSVarRegion("initial")),
	))}
	sibling := Scenario{ID: "cssvar-second", Title: "空前缀与组件覆盖", Description: "空前缀会生成 --color-primary；组件全局 token 仍使用全局变量名，组件专属 token 使用组件名。", Content: config.Provider(config.Props{ID: "cssvar-b", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some(""), Key: "empty-prefix"}, Token: theme.Token{"colorPrimary": "#138752"}, Components: map[string]theme.Component{"Switch": {Token: theme.Token{"trackHeight": 30, "handleSize": 26, "trackMinWidth": 60, "colorPrimary": "#d4380d"}}}}}, themePanel("cssvar-second-panel", "空前缀 · 局部覆盖", switcher.New(switcher.Props{ID: "cssvar-sibling", DefaultChecked: option.Some(true), Attrs: templ.Attributes{"aria-label": "空前缀局部开关"}}), button.New(button.Props{ID: "cssvar-sibling-button", Type: button.Primary}, antgo.Text("全局绿色"))))}
	duplicate := Scenario{ID: "cssvar-shared", Title: "共享 key 的变量覆盖", Description: "相同 key 共享变量，后写入的主题会影响两侧。需要独立主题时使用不同 key。", Wide: true, Content: antgo.Group(
		config.Provider(config.Props{ID: "cssvar-dup-a", Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "shared-theme"}, Token: theme.Token{"colorPrimary": "#ff0000"}}}, themePanel("cssvar-dup-panel-a", "共享主题 A", switcher.New(switcher.Props{ID: "cssvar-dup-switch-a", DefaultChecked: option.Some(true), Attrs: templ.Attributes{"aria-label": "共享主题 A"}}), button.New(button.Props{ID: "cssvar-dup-change", OnClick: event.Do[button.Click](config.SetToken(config.TokenTarget{Scope: "cssvar-dup-a", Name: "colorPrimary"}, "#722ed1"))}, antgo.Text("A 写入紫色")))),
		config.Provider(config.Props{ID: "cssvar-dup-b", Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "shared-theme"}, Token: theme.Token{"colorPrimary": "#00ff00"}}}, themePanel("cssvar-dup-panel-b", "共享主题 B", switcher.New(switcher.Props{ID: "cssvar-dup-switch-b", DefaultChecked: option.Some(true), Attrs: templ.Attributes{"aria-label": "共享主题 B"}}))),
	)}
	libraryClasses := Scenario{ID: "cssvar-library-classes", Title: "组件样式类与主题 key", Description: "key 只由主题系统管理；切换命名空间不移除组件自身样式类，受控状态类和命名空间类分别保留。", Wide: true, Content: antgo.Group(
		config.Provider(config.Props{ID: "cssvar-library-button", PrefixCls: "audit", Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "audit-btn-primary"}}}, button.New(button.Props{ID: "cssvar-library-button-target", Type: button.Primary}, antgo.Text("Primary 样式"))),
		config.Provider(config.Props{ID: "cssvar-library-input", PrefixCls: "audit", Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "audit-input-lg"}}}, input.New(input.Props{ID: "cssvar-library-input-target", Size: "large", Placeholder: "Large 输入"})),
		config.Provider(config.Props{ID: "cssvar-library-check", PrefixCls: "audit", Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "audit-checkbox-wrapper-checked"}}}, checkbox.New(checkbox.Props{ID: "cssvar-library-check-target", DefaultChecked: option.Some(true)}, antgo.Text("勾选状态"))),
		config.Provider(config.Props{ID: "cssvar-library-switch", PrefixCls: "audit", Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "audit-switch-checked"}}}, switcher.New(switcher.Props{ID: "cssvar-library-switch-target", DefaultChecked: option.Some(true), Attrs: templ.Attributes{"aria-label": "命名空间状态类"}})),
		themeButton("cssvar-library-change", "切换样式命名空间", config.SetTheme("cssvar-library-button", theme.Config{CSSVar: &theme.CSSVar{Key: "next-button"}}), config.SetTheme("cssvar-library-input", theme.Config{CSSVar: &theme.CSSVar{Key: "next-input"}}), config.SetTheme("cssvar-library-check", theme.Config{CSSVar: &theme.CSSVar{Key: "next-check"}}), config.SetTheme("cssvar-library-switch", theme.Config{CSSVar: &theme.CSSVar{Key: "next-switch"}})),
	)}
	status := Scenario{ID: "cssvar-form-status", Title: "字段状态与命名空间", Description: "Form 的校验状态和主题 key 分别管理，清除错误不删除当前 key，切换主题也不会保留过期错误类。", Wide: true, Content: config.Provider(config.Props{ID: "cssvar-status-scope", PrefixCls: "statusaudit", Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "statusaudit-input-status-error"}}}, themePanel("cssvar-status-panel", "Form 状态",
		form.New(form.Props[CSSVarStatusValues]{Ref: statusForm, Layout: "vertical"}, form.Item(form.ItemProps{Name: form.Path("value"), Label: "状态字段"}, input.New(input.Props{ID: "cssvar-status-target"}))),
		themeButton("cssvar-status-error", "设置字段错误", statusForm.SetFields(form.FieldData{Name: form.Path("value"), Errors: []string{"字段错误"}, Touched: option.Some(true)})),
		themeButton("cssvar-status-clear", "清除字段错误", statusForm.SetFields(form.FieldData{Name: form.Path("value"), Errors: []string{}, Touched: option.Some(false), Validating: option.Some(false)})),
		themeButton("cssvar-status-key", "切换字段主题 key", config.SetTheme("cssvar-status-scope", theme.Config{CSSVar: &theme.CSSVar{Key: "next-status"}})),
	))}
	unicode := Scenario{ID: "cssvar-unicode", Title: "Unicode 前缀", Description: "变量名的小写转换同时处理扩展映射、上下文映射与中文字符，Go 首屏和浏览器使用相同名称。", Wide: true, Content: antgo.Group(
		config.Provider(config.Props{ID: "cssvar-unicode-i", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("İ"), Key: "unicode-i"}, Token: theme.Token{"colorPrimary": "#722ed1"}}}, themePanel("cssvar-unicode-i-panel", "İ · 扩展映射", switcher.New(switcher.Props{ID: "cssvar-unicode-i-control", DefaultChecked: option.Some(true), Attrs: templ.Attributes{"aria-label": "Unicode I 前缀"}}))),
		config.Provider(config.Props{ID: "cssvar-unicode-sigma", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("ΟΣ"), Key: "unicode-sigma"}, Token: theme.Token{"colorPrimary": "#722ed1"}}}, themePanel("cssvar-unicode-sigma-panel", "ΟΣ · 上下文映射", switcher.New(switcher.Props{ID: "cssvar-unicode-sigma-control", DefaultChecked: option.Some(true), Attrs: templ.Attributes{"aria-label": "Unicode Sigma 前缀"}}))),
		config.Provider(config.Props{ID: "cssvar-unicode-cjk", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("中文"), Key: "unicode-cjk"}, Token: theme.Token{"colorPrimary": "#722ed1"}}}, themePanel("cssvar-unicode-cjk-panel", "中文前缀", switcher.New(switcher.Props{ID: "cssvar-unicode-cjk-control", DefaultChecked: option.Some(true), Attrs: templ.Attributes{"aria-label": "中文前缀"}}))),
	)}
	unicode.Content = antgo.Group(unicode.Content,
		config.Provider(config.Props{ID: "cssvar-unicode-combining", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("E\u0301"), Key: "unicode-combining"}, Token: theme.Token{"colorPrimary": "#722ed1"}}}, themePanel("cssvar-unicode-combining-panel", "É · 组合字符", switcher.New(switcher.Props{ID: "cssvar-unicode-combining-control", DefaultChecked: option.Some(true), Attrs: templ.Attributes{"aria-label": "组合字符前缀"}}))),
		config.Provider(config.Props{ID: "cssvar-unicode-emoji", Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("🌊"), Key: "unicode-emoji"}, Token: theme.Token{"colorPrimary": "#722ed1"}}}, themePanel("cssvar-unicode-emoji-panel", "🌊 · Unicode 标识符", switcher.New(switcher.Props{ID: "cssvar-unicode-emoji-control", DefaultChecked: option.Some(true), Attrs: templ.Attributes{"aria-label": "Unicode 标识符前缀"}}))),
	)
	unicode.Content = antgo.Group(unicode.Content,
		config.Provider(config.Props{ID: "cssvar-class-prefix", PrefixCls: "a:b", Theme: &theme.Config{CSSVar: &theme.CSSVar{Key: "class-prefix-theme"}, Token: theme.Token{"colorPrimary": "#722ed1"}}}, themePanel("cssvar-class-prefix-panel", "组件 class 前缀与 CSS 标识符转义", switcher.New(switcher.Props{ID: "cssvar-class-prefix-control", DefaultChecked: option.Some(true), Attrs: templ.Attributes{"aria-label": "组件前缀派生变量"}}))),
	)
	return []Scenario{scoped, sibling, duplicate, libraryClasses, status, unicode}
}
