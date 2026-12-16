package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/affix"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

//go:embed affix-audit.json
var affixAuditJSON []byte

type affixProfile struct {
	ID, Target, ProviderTarget, Prefix, RootClass, OuterClass, ProviderClass, Mode, VariablePrefix, VariableKey, Direction string
	OffsetTop, OffsetBottom                                                                                                *float64
	Hashed                                                                                                                 *bool
	ZeroRuntime, StaticStyle                                                                                               bool
	Token, ComponentToken                                                                                                  theme.Token
	ProviderStyle, OuterStyle                                                                                              semantic.Style
}

func affixProfiles() ([]affixProfile, error) {
	var value struct{ Profiles []affixProfile }
	err := json.Unmarshal(affixAuditJSON, &value)
	return value.Profiles, err
}
func affixTarget(kind string) container.Ref {
	switch kind {
	case "window":
		return container.Window()
	case "element":
		return container.Element("affix79-scroll")
	case "null":
		return container.None()
	default:
		return container.Ref{}
	}
}
func AffixAudit(id string, changed event.Binding[affix.Change]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		profiles, err := affixProfiles()
		if err != nil {
			return err
		}
		var p *affixProfile
		for i := range profiles {
			if profiles[i].ID == id {
				p = &profiles[i]
				break
			}
		}
		if p == nil {
			return fmt.Errorf("affix: unknown audit %q", id)
		}
		root := config.Props{ID: "affix79-scope", TargetContainer: affixTarget(p.ProviderTarget), Affix: &config.AffixConfig{Class: p.ProviderClass, Style: p.ProviderStyle}}
		if p.Target == "inherit" {
			root.TargetContainer = container.Element("affix79-scroll")
		}
		if p.Direction == "rtl" {
			root.Direction = config.RTL
		}
		t := &theme.Config{Token: p.Token, Components: map[string]theme.Component{"Affix": {Token: p.ComponentToken}}, ZeroRuntime: option.Some(p.ZeroRuntime)}
		if p.Hashed != nil {
			t.Hashed = option.Some(*p.Hashed)
		}
		switch p.Mode {
		case "dark":
			t.Algorithm = []theme.Algorithm{theme.DarkAlgorithm}
		case "compact":
			t.Algorithm = []theme.Algorithm{theme.CompactAlgorithm}
		case "dark-compact":
			t.Algorithm = []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}
		}
		if p.VariablePrefix != "" {
			t.CSSVar = &theme.CSSVar{Prefix: option.Some(p.VariablePrefix), Key: p.VariableKey}
		}
		root.Theme = t
		ref := affix.NewRef("affix79-pin")
		props := affix.Props{Ref: ref, Class: p.OuterClass, RootClass: p.RootClass, PrefixCls: p.Prefix, Target: affixTarget(p.Target), OnChange: changed, Style: semantic.Style{"position": "relative", "width": "320px", "margin": "11px", "padding": "0px"}}
		for k, v := range p.OuterStyle {
			props.Style[k] = v
		}
		if p.OffsetTop != nil {
			props.OffsetTop = option.Some(*p.OffsetTop)
		}
		if p.OffsetBottom != nil {
			props.OffsetBottom = option.Some(*p.OffsetBottom)
		}
		content := antgo.Group(
			element.New("section", element.Props{ID: "affix79-child", Class: "sample-child", Style: semantic.Style{"height": "60px", "margin": "3px", "padding": "5px", "background": "#e6f4ff"}}, antgo.Text("Affix content")),
			element.New("section", element.Props{ID: "affix79-prefix-child", Class: func() string {
				if p.Prefix != "" {
					return p.Prefix + "-child"
				}
				return "ant-affix-child"
			}(), Style: semantic.Style{"margin": "3px", "padding": "5px"}}, antgo.Text("Prefix content")),
		)
		pin := affix.New(props, content)
		scrollStyle := semantic.Style{"position": "relative", "width": "600px", "height": "240px", "overflow": "auto", "border": "3px solid #8c8c8c", "margin-top": "70px", "box-sizing": "content-box"}
		contents := []templ.Component{
			element.New("div", element.Props{Style: semantic.Style{"height": "180px", "width": "900px"}}),
			antgo.Region("affix79-region", pin), element.New("div", element.Props{Style: semantic.Style{"height": "900px", "width": "900px"}}),
		}
		components := []templ.Component{}
		if p.StaticStyle {
			components = append(components, affix.Styles())
		}
		components = append(components, element.New("div", element.Props{ID: "affix79-host", Style: semantic.Style{"font-family": "monospace", "font-size": "18px", "line-height": "2", "color": "rgb(90, 80, 70)", "box-sizing": "content-box"}},
			element.New("div", element.Props{ID: "affix79-scroll", Style: scrollStyle}, contents...),
			element.New("div", element.Props{Style: semantic.Style{"height": "1400px"}}),
		))
		components = append(components, element.New("div", element.Props{ID: "affix79-drivers", Style: semantic.Style{"position": "fixed", "bottom": "8px", "right": "8px"}}, button.New(button.Props{ID: "affix79-force", OnClick: event.Do[button.Click](ref.UpdatePosition())}, antgo.Text("Update position"))), element.New("div", element.Props{Attrs: templ.Attributes{"hidden": true}}, input.New(input.Props{ID: "affix79-report", Bind: state.Bind(state.New("affix79-report", "none")), ReadOnly: true})))
		return config.Provider(root, components...).Render(ctx, w)
	})
}

func Affixes(changed event.Binding[affix.Change], refresh event.Binding[button.Click]) []Scenario {
	ref := affix.NewRef("affix79-doc-pin")
	scroll := element.New("div", element.Props{ID: "affix79-doc-scroll", Style: semantic.Style{"height": "240px", "width": "100%", "overflow": "auto", "border": "1px solid var(--ant-color-border)", "padding": "16px"}},
		element.New("div", element.Props{Style: semantic.Style{"height": "70px"}}, antgo.Text("向下滚动此容器")),
		antgo.Region("affix79-doc-region", AffixDocTarget(changed)),
		element.New("div", element.Props{Style: semantic.Style{"height": "700px"}}),
	)
	return []Scenario{
		{ID: "affix-state", Title: "固定状态回调", Description: "OnChange 比较任务创建时的渲染状态；独立测量可以分别通知相同值，次数受浏览器调度影响。", Content: input.New(input.Props{ID: "affix79-report", Bind: state.Bind(state.New("affix79-report", "none")), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "最近固定状态"}})},
		{ID: "affix-container", Title: "自定义滚动容器", Description: "目标使用元素 ID 声明，监听该容器的滚动与尺寸变化；固定内容保留原来的布局占位。", Wide: true, Content: antgo.Group(scroll, button.New(button.Props{ID: "affix79-doc-update", OnClick: event.Do[button.Click](ref.UpdatePosition())}, antgo.Text("重新测量")), button.New(button.Props{ID: "affix79-doc-refresh", OnClick: refresh}, antgo.Text("更新区域")))},
		{ID: "affix-bottom", Title: "底部偏移", Description: "内容起点超过容器底边，触发距离底边 12px 的固定；向下滚动后解除，同时声明上下偏移时优先上边。", Wide: true, Content: element.New("div", element.Props{ID: "affix79-doc-bottom-scroll", Style: semantic.Style{"height": "200px", "width": "100%", "overflow": "auto", "border": "1px solid var(--ant-color-border)"}}, element.New("div", element.Props{Style: semantic.Style{"height": "240px"}}), affix.New(affix.Props{ID: "affix79-doc-bottom", Target: container.Element("affix79-doc-bottom-scroll"), OffsetBottom: option.Some(12.0)}, button.New(button.Props{}, antgo.Text("固定在底部"))), element.New("div", element.Props{Style: semantic.Style{"height": "700px"}}))},
		{ID: "affix-null", Title: "禁用目标与配置继承", Description: "None 表示原生 null 目标，初次不会固定。省略 Target 继承 TargetContainer；Window 可显式覆盖父容器。", Content: config.Provider(config.Props{TargetContainer: container.None(), Affix: &config.AffixConfig{Class: "affix-provider-outer"}}, affix.New(affix.Props{}, button.New(button.Props{}, antgo.Text("普通文档流"))))},
	}
}
func AffixDocTarget(changed event.Binding[affix.Change]) templ.Component {
	return affix.New(affix.Props{Ref: affix.NewRef("affix79-doc-pin"), Target: container.Element("affix79-doc-scroll"), OffsetTop: option.Some(0.0), OnChange: changed}, button.New(button.Props{Type: button.Primary}, antgo.Text("跟随容器固定")))
}

func AffixDocumentation(changed event.Binding[affix.Change], refresh event.Binding[button.Click]) []Scenario {
	scenarios := Affixes(changed, refresh)
	containerDemo := scenarios[1]
	containerDemo.Description = "滚动框内的内容，按钮会固定在顶部；下方显示最近一次固定状态，也可以重新测量和更新区域。"
	containerDemo.Content = affixDemoFrame("container", "自定义滚动容器与固定状态")
	bottomDemo := scenarios[2]
	bottomDemo.Content = affixDemoFrame("bottom", "底部偏移")
	return []Scenario{containerDemo, bottomDemo, scenarios[3]}
}

func AffixFrame(kind string, changed event.Binding[affix.Change], refresh event.Binding[button.Click]) templ.Component {
	scenarios := Affixes(changed, refresh)
	switch kind {
	case "container":
		return affixDemoSurface(antgo.Group(scenarios[1].Content, scenarios[0].Content))
	case "bottom":
		return affixDemoSurface(scenarios[2].Content)
	default:
		return templ.ComponentFunc(func(context.Context, io.Writer) error {
			return fmt.Errorf("affix: unknown documentation frame %q", kind)
		})
	}
}
