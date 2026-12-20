package demos

import (
	"context"
	"io"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

func themePanel(id, title string, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, err := config.ScopeID(ctx)
		if err != nil {
			return err
		}
		return themePanelTemplate(id, title, scope, antgo.Group(children...)).Render(ctx, w)
	})
}
func themeButton(id, text string, action ...event.Action) templ.Component {
	props := button.Props{ID: id, Type: button.Primary}
	if len(action) > 0 {
		props.OnClick = event.Do[button.Click](action...)
	}
	return button.New(props, antgo.Text(text))
}
func Themes(update event.Binding[input.Change]) []Scenario {
	messageRef := message.NewRef("theme-message-holder")
	primary := state.New("theme-primary", "#7b2cbf")
	shared := state.New("theme-value", "共享受控值")
	radius := state.Bind(state.New("theme-radius", 6.0))
	return []Scenario{
		{ID: "theme-seed", Title: "任意 seed", Description: "主色、字体、圆角与尺寸由同源规则计算。", Content: config.Provider(config.Props{ID: "theme-static", Theme: &theme.Config{Token: theme.Token{"colorPrimary": "#7b2cbf", "borderRadius": 12, "fontSize": 16, "controlHeight": 36}}}, themePanel("theme-static-panel", "Purple · 自定义 seed", themeButton("theme-static-button", "主题按钮"), input.New(input.Props{ID: "theme-static-input", DefaultValue: option.Some("主题输入")}), checkbox.New(checkbox.Props{ID: "theme-static-check", DefaultChecked: option.Some(true)}, antgo.Text("主题复选框"))))},
		{ID: "theme-nesting", Title: "继承与重置", Description: "暗色紧凑父级，局部组件覆盖，以及 inherit=false 的独立主题。", Content: config.Provider(config.Props{ID: "theme-parent", Theme: &theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}, Token: theme.Token{"colorPrimary": "#13c2c2"}}}, themePanel("theme-parent-panel", "Dark + Compact", themeButton("theme-parent-button", "父级按钮"), config.Provider(config.Props{ID: "theme-child", Theme: &theme.Config{Token: theme.Token{"borderRadius": 0}, Components: map[string]theme.Component{"Button": {Token: theme.Token{"paddingInline": 4, "fontWeight": 600}}}}}, themePanel("theme-child-panel", "继承父级，按钮局部覆盖", themeButton("theme-child-button", "子级按钮"))), config.Provider(config.Props{ID: "theme-isolated", Theme: &theme.Config{Inherit: option.Some(false), Token: theme.Token{"colorPrimary": "#d85e00"}}}, themePanel("theme-isolated-panel", "不继承父级", themeButton("theme-isolated-button", "独立按钮")))))},
		{ID: "theme-dynamic", Title: "本地切换与字段保留", Description: "输入任意主色后应用；切换算法保留输入、选择、焦点和消息的生命周期。", Content: config.Provider(config.Props{ID: "theme-live"}, themePanel("theme-live-panel", "Live theme", themeButton("theme-live-button", "主题预览"),
			themeButton("theme-set-light", "默认", config.SetTheme("theme-live", theme.Config{})), themeButton("theme-set-dark", "暗色", config.SetTheme("theme-live", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("theme-set-compact", "紧凑", config.SetTheme("theme-live", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})),
			input.New(input.Props{ID: "theme-primary", Bind: state.Bind(primary), Attrs: templ.Attributes{"aria-label": "主题主色"}}), themeButton("theme-apply-color", "应用主色", config.SetTokenFrom(config.TokenTarget{Scope: "theme-live", Name: "colorPrimary"}, primary)), themeButton("theme-radius-zero", "圆角归零", config.SetToken(config.TokenTarget{Scope: "theme-live", Name: "borderRadius"}, 0)),
			input.New(input.Props{ID: "theme-draft", DefaultValue: option.Some("保留这个草稿"), Attrs: templ.Attributes{"aria-label": "主题草稿"}}), input.New(input.Props{ID: "theme-controlled", Bind: state.Bind(shared), Attrs: templ.Attributes{"aria-label": "主题共享值"}}), checkbox.New(checkbox.Props{ID: "theme-live-check"}, antgo.Text("保留勾选")), message.NewHolder(message.HolderProps{Ref: messageRef}), themeButton("theme-message", "显示消息", messageRef.Success("消息继承创建者主题"))))},
		{ID: "theme-bindings", Title: "绑定本地状态", Description: "拖动滑块调整当前面板和按钮的圆角。浏览器在同一帧内合并更新，其他主题保持原样。", Content: config.Provider(config.Props{
			ID: "theme-bound", TokenBindings: config.TokenBindings{"borderRadius": radius},
		}, themePanel("theme-bound-panel", "圆角",
			slider.New(slider.Props[float64]{ID: "theme-radius", Bind: radius, Min: option.Some(0.0), Max: option.Some(16.0), AriaLabelForHandle: "主题圆角", Style: semantic.Style{"width": "180px", "max-width": "90%"}}),
			themeButton("theme-radius-button", "预览按钮"),
		))},
		ThemeRegion(update),
	}
}
func ThemeRegion(update event.Binding[input.Change]) Scenario {
	return Scenario{ID: "theme-region-demo", Title: "Region 与主题上下文", Description: "输入版本更新区域；nested/lazy 添加局部主题，其他值移除。资源等待期间继续切换主题。", Content: config.Provider(config.Props{ID: "theme-region", Theme: &theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}, Token: theme.Token{"colorPrimary": "#7b2cbf"}}}, themePanel("theme-region-panel", "Scoped Region", themeButton("theme-region-light", "区域默认主题", config.SetTheme("theme-region", theme.Config{Token: theme.Token{"colorPrimary": "#138752"}})), themeButton("theme-region-dark", "区域暗色主题", config.SetTheme("theme-region", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}, Token: theme.Token{"colorPrimary": "#7b2cbf"}})), input.New(input.Props{ID: "theme-region-request", OnChange: update, Attrs: templ.Attributes{"aria-label": "主题区域版本"}}), antgo.Region("theme-region-editor", ThemeRegionBody("initial"))))}
}
func ThemeRegionBody(version string) templ.Component {
	var extra templ.Component
	if version == "nested" || version == "lazy" {
		children := []templ.Component{themeButton("theme-region-nested-button", "新增主题按钮")}
		if version == "lazy" {
			children = append(children, checkbox.New(checkbox.Props{ID: "theme-region-lazy"}, antgo.Text("新增主题复选框")))
		}
		extra = config.Provider(config.Props{ID: "theme-region-added", Theme: &theme.Config{Token: theme.Token{"colorPrimary": "#d85e00"}}}, themePanel("theme-region-added-panel", "新增局部主题", children...))
	}
	return themeRegionBodyTemplate(version, antgo.Group(input.New(input.Props{ID: "theme-region-draft", DefaultValue: option.Some("区域初值 · " + version), Attrs: templ.Attributes{"aria-label": "主题区域草稿"}}), themeButton("theme-region-button", "区域主题按钮"), extra))
}
