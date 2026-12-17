package demos

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/layout"
	"github.com/haokejie/antgo-ui/components/skeleton"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

const TokenWarningAlgorithm theme.Algorithm = "go:warning-tokens@1"

func TokenWarningDefinition() theme.Definition {
	return theme.Definition{Name: TokenWarningAlgorithm, Derive: func(seed, previous theme.Token) (theme.Token, error) {
		result, err := theme.Builtin(theme.DefaultAlgorithm, seed, previous)
		if err != nil {
			return nil, err
		}
		result["color"] = "#ccd9ea"
		return result, nil
	}}
}
func TokenWarningTheme(mode string) theme.Config {
	l := theme.Token{"bodyBg": "#edf2fa", "headerBg": "#12406a", "triggerBg": "#0e2e4d"}
	s := theme.Token{"gradientFromColor": "#ccd9ea", "gradientToColor": "#9db4d0"}
	if mode == "legacy" {
		l = theme.Token{"colorBgBody": "#edf2fa", "colorBgHeader": "#12406a", "colorBgTrigger": "#0e2e4d"}
		s = theme.Token{"color": "#ccd9ea", "colorGradientEnd": "#9db4d0"}
	}
	if mode == "both" {
		l["colorBgBody"] = "#aa0000"
		l["colorBgHeader"] = "#bb0000"
		l["colorBgTrigger"] = "#cc0000"
		s["color"] = "#dd0000"
		s["colorGradientEnd"] = "#ee0000"
	}
	if mode == "falsy" {
		l = theme.Token{"colorBgBody": "", "colorBgHeader": "", "colorBgTrigger": ""}
		s = theme.Token{"color": "", "colorGradientEnd": ""}
	}
	return theme.Config{Algorithm: []theme.Algorithm{theme.DefaultAlgorithm}, Components: map[string]theme.Component{"Layout": {Token: l}, "Skeleton": {Token: s}}}
}
func TokenWarningRegion(mode string) templ.Component {
	switch mode {
	case "layout":
		return layout.New(layout.Props{ID: "token-region-layout", Key: key.String("layout"), Style: semantic.Style{"min-height": "80px", "padding": "16px"}}, antgo.Text("Layout 已挂载"))
	case "loaded":
		return skeleton.New(skeleton.Props{Loading: option.Some(false)}, input.New(input.Props{ID: "token-region-input", Key: key.String("draft"), DefaultValue: option.Some("透明内容草稿"), Attrs: templ.Attributes{"aria-label": "透明区域草稿"}}))
	case "both":
		return antgo.Group(TokenWarningRegion("layout"), TokenWarningRegion("loaded"))
	case "late":
		return layout.New(layout.Props{}, templ.ComponentFunc(func(context.Context, io.Writer) error { return errors.New("token-warning late render fault") }))
	case "bad":
		return layout.New(layout.Props{Style: semantic.Style{"padding": "1px;display:none"}})
	default:
		return input.New(input.Props{ID: "token-region-placeholder", DefaultValue: option.Some("等待挂载"), Attrs: templ.Attributes{"aria-label": "区域占位内容"}})
	}
}
func tokenButtons(scope string) []templ.Component {
	return []templ.Component{themeButton(scope+"-legacy", "旧 token", config.SetTheme(scope, TokenWarningTheme("legacy"))), themeButton(scope+"-modern", "新 token", config.SetTheme(scope, TokenWarningTheme("modern"))), themeButton(scope+"-both", "同时指定", config.SetTheme(scope, TokenWarningTheme("both"))), themeButton(scope+"-dark", "暗色", config.SetTheme(scope, theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton(scope+"-compact", "紧凑", config.SetTheme(scope, theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}}))}
}
func tokenPanel(scope, title string, initial string, body ...templ.Component) templ.Component {
	t := TokenWarningTheme(initial)
	nodes := tokenButtons(scope)
	nodes = append(nodes, body...)
	return config.Provider(config.Props{ID: scope, Theme: &t}, themePanel(scope+"-panel", title, nodes...))
}

type tokenFormValues struct {
	Name string `json:"name"`
}

func TokenWarnings(update event.Binding[input.Change], initial, view string) []Scenario {
	if initial != "legacy" && initial != "both" && initial != "falsy" {
		initial = "modern"
	}
	primary := Scenario{ID: "token-warning-primary-demo", Title: "旧名、新名与覆盖顺序", Description: "旧 token 即使为空字符串、0 或 false 也会逐条提示，现代字段优先。将旧名替换成现代字段，配色保持一致；同时指定时仍提示旧名弃用。", Wide: true, Content: tokenPanel("token-warning-scope", "主题 token · 迁移对照", initial, layoutSurface(layoutFrame("token-warning-layout", layout.SiderProps{Collapsible: true, Breakpoint: layout.MD})), skeleton.New(skeleton.Props{ID: "token-warning-skeleton", Active: true, Avatar: true, Paragraph: skeleton.ParagraphConfig{Rows: option.Some(2)}}))}
	transparent := Scenario{ID: "token-warning-transparent-demo", Title: "透明内容也消费主题", Description: "Loading=false 不增加元素包装或公开 ID，仍保留主题消费关系，未来切换旧 token 时继续诊断。", Wide: true, Content: tokenPanel("token-warning-transparent-scope", "Skeleton · 加载完成", initial, tokenTransparent())}
	old := TokenWarningTheme("legacy")
	region := Scenario{ID: "token-warning-region-demo", Title: "配置与实际挂载分开", Description: "只有 Provider 不发警告。输入 layout、loaded、both 或 none 挂载内容；late / bad 验证失败时保留旧区域且不发布该次客户端诊断。", Wide: true, Content: config.Provider(config.Props{ID: "token-warning-region-scope", Theme: &old}, tokenStack(input.New(input.Props{ID: "token-warning-region-editor", OnChange: update, Attrs: templ.Attributes{"aria-label": "主题诊断区域模式"}}), antgo.Region("token-warning-region", TokenWarningRegion("none"))))}
	prepared := Scenario{ID: "token-warning-prepared-demo", Title: "显式预备与真实激活", Description: "自定义 trigger 在 SSR 预备一次；其中的透明 Skeleton 在低于 SM 真正挂载后才消费旧 token。隐藏、重挂与回滚复用统一生命周期。", Wide: true, Content: layoutSurface(layoutFrame("token-warning-prepared", layout.SiderProps{Breakpoint: layout.SM, CollapsedWidth: 0, PrepareTrigger: true, ZeroWidthTriggerStyle: semantic.Style{"width": "240px", "height": "auto", "line-height": "1.5", "left": "100%", "right": "auto", "top": "128px"}, Trigger: content.View(config.Provider(config.Props{ID: "token-warning-prepared-child", Theme: &old}, skeleton.New(skeleton.Props{Loading: option.Some(false)}, tokenPreparedInput())))}))}
	size := switcher.Medium
	if initial == "legacy" || initial == "both" {
		size = switcher.Default
	}
	strict := Scenario{ID: "token-warning-strict-demo", Title: "与 Warning.Strict 独立", Description: "Warning.Strict=false 聚合组件 prop 弃用；主题 token 诊断使用独立通道，仍逐条输出 error，并按当前页面完整消息去重。", Wide: true, Content: config.Provider(config.Props{ID: "token-warning-strict", Warning: &config.WarningConfig{Strict: option.Some(false)}}, tokenPanel("token-warning-strict-scope", "两种弃用通道", initial, layoutSurface(layoutFrame("token-warning-strict-layout", layout.SiderProps{Breakpoint: layout.MD})), skeleton.Button(skeleton.ElementProps{}), switcher.New(switcher.Props{ID: "token-warning-strict-switch", Size: size, CheckedChildren: antgo.Text("开"), UncheckedChildren: antgo.Text("关"), Attrs: templ.Attributes{"aria-label": "两种弃用通道开关"}})))}
	ref := form.NewRef("token-warning-form", option.Some(tokenFormValues{Name: "表单初值"}))
	reset := Scenario{ID: "token-warning-reset-demo", Title: "表单重置与无根消费", Description: "重置真实 Form 字段时，透明内容的主题消费与输入一起重建。只保留当前活节点，不保留已经销毁的声明。", Wide: true, Content: tokenPanel("token-warning-reset-scope", "Form · 透明字段", initial, form.New(form.Props[tokenFormValues]{ID: "token-warning-form", Ref: ref}, form.Item(form.ItemProps{Name: form.Path("name"), Label: "名称"}, skeleton.New(skeleton.Props{Loading: option.Some(false)}, input.New(input.Props{ID: "token-warning-reset-input", Attrs: templ.Attributes{"aria-label": "诊断表单字段"}}))), button.New(button.Props{ID: "token-warning-reset", OnClick: event.Do[button.Click](ref.Reset())}, antgo.Text("重置字段"))))}
	goTheme := theme.Config{Components: map[string]theme.Component{"Skeleton": {Algorithms: []theme.Algorithm{TokenWarningAlgorithm}}}}
	algorithm := Scenario{ID: "token-warning-algorithm-demo", Title: "算法产生的旧字段", Description: "组件 Go 算法在显式主题端点计算一次；诊断事实随计算结果下发，不为警告重复执行算法，也不只检查原始参数。", Wide: true, Content: tokenPanel("token-warning-algorithm-scope", "Go · 组件算法", initial, themeButton("token-warning-go", "Go 组件主题", config.SetTheme("token-warning-algorithm-scope", goTheme)), skeleton.New(skeleton.Props{ID: "token-warning-go-skeleton"}))}
	all := []Scenario{primary, transparent, region, prepared, strict, reset, algorithm}
	names := []string{"primary", "transparent", "region", "prepared", "strict", "reset", "algorithm"}
	for i, name := range names {
		if view == name {
			return []Scenario{all[i]}
		}
	}
	return all
}

// The interactive custom trigger owns its click so editing does not toggle Sider.
func tokenPreparedInput() templ.Component {
	return flex.New(flex.Props{Style: semantic.Style{"position": "relative", "z-index": "1", "width": "100%"}, Events: event.DOMEvents{{Type: "click", StopPropagation: true, Binding: event.Do[event.DOMEvent](event.NewCommand("component.focus", "token-warning-prepared-input", any(nil)))}}}, input.New(input.Props{ID: "token-warning-prepared-input", DefaultValue: option.Some("预备内容"), Attrs: templ.Attributes{"aria-label": "预备诊断输入"}}))
}
