package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

const BrandAlgorithm theme.Algorithm = "go:brand@1"

func ThemeRegistry(extra ...theme.Definition) (*theme.Registry, error) {
	defs := []theme.Definition{{Name: BrandAlgorithm, Derive: func(seed, previous theme.Token) (theme.Token, error) {
		seed["controlHeight"] = seed["controlHeight"].(float64) + 4
		return theme.Builtin(theme.DefaultAlgorithm, seed, previous)
	}}}
	return theme.NewRegistry(append(defs, extra...)...)
}
func GoTheme(update event.Binding[input.Change], preset theme.Resolved) Scenario {
	primary := state.New("go-primary-model", "#7b2cbf")
	status := state.New("go-status-model", "尚未应用")
	return Scenario{ID: "go-theme-demo", Title: "注册 Go 算法", Description: "SSR 计算 brand 算法；预计算结果直接切换，新 token 经显式 /actions/theme-compute 端点计算。等待期间可继续输入。", Content: config.Provider(config.Props{ID: "go-live", Theme: &theme.Config{Algorithm: []theme.Algorithm{BrandAlgorithm}, Token: theme.Token{"colorPrimary": "#7b2cbf"}}}, themePanel("go-panel", "Go brand · 控件高度 +4",
		themeButton("go-button", "Go 主题按钮"),
		themeButton("go-preset", "预计算主题", config.SetResolved("go-live", preset)),
		themeButton("go-initial", "初始主题", config.SetTheme("go-live", theme.Config{Algorithm: []theme.Algorithm{BrandAlgorithm}, Token: theme.Token{"colorPrimary": "#7b2cbf"}})),
		themeButton("go-builtin", "内置主题", config.SetTheme("go-live", theme.Config{})),
		input.New(input.Props{ID: "go-primary", Bind: state.Bind(primary), Attrs: templ.Attributes{"aria-label": "Go 主题主色"}}),
		themeButton("go-apply", "Go 计算主色", config.SetTokenFrom(config.TokenTarget{Scope: "go-live", Name: "colorPrimary"}, primary)),
		themeButton("go-group", "模型与主题一起应用", state.Set(status, "已计算"), config.SetTokenFrom(config.TokenTarget{Scope: "go-live", Name: "colorPrimary"}, primary)),
		input.New(input.Props{ID: "go-status", Bind: state.Bind(status), Attrs: templ.Attributes{"aria-label": "Go 主题状态"}}),
		input.New(input.Props{ID: "go-draft", DefaultValue: option.Some("等待时保留草稿"), Attrs: templ.Attributes{"aria-label": "Go 主题草稿"}}),
		checkbox.New(checkbox.Props{ID: "go-check"}, antgo.Text("保留勾选")),
		input.New(input.Props{ID: "go-region-request", Placeholder: "输入版本以新增 Go 子主题", OnChange: update, Attrs: templ.Attributes{"aria-label": "Go 主题区域版本"}}),
		antgo.Region("go-editor", GoThemeRegionBody("initial")),
	))}
}
func GoThemeRegionBody(version string) templ.Component {
	children := []templ.Component{input.New(input.Props{ID: "go-region-draft", DefaultValue: option.Some("区域草稿 · " + version)}), themeButton("go-region-button", "区域按钮")}
	if version != "initial" {
		children = append(children, config.Provider(config.Props{ID: "go-added", Theme: &theme.Config{Token: theme.Token{"borderRadius": 0}, Components: map[string]theme.Component{"Button": {Algorithm: option.Some(true), Token: theme.Token{"controlHeight": 40}}}}}, themePanel("go-added-panel", "Go 子主题 · "+version, themeButton("go-added-button", "组件算法按钮"))))
	}
	return antgo.Group(children...)
}
