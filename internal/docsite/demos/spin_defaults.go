package demos

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

func SpinDefaultsRegistry() (*content.Registry, error) {
	defs := []content.Definition{}
	for _, source := range []string{"a", "b", "provider", "local", "owned"} {
		defs = append(defs, content.Definition{Name: SpinDefaultName(source), Root: func(attrs templ.Attributes, _ templ.Component) templ.Component {
			attrs["data-spin-default-source"] = source
			attrs["aria-label"] = "加载指示器 " + source
			if source == "owned" {
				owner, _ := attrs["data-antgo-spin-custom"].(string)
				return element.HTML("span")(attrs, input.New(input.Props{ID: owner + "-owned", DefaultValue: option.Some("指示器草稿")}))
			}
			label := map[string]string{"a": "A", "b": "B", "provider": "P", "local": "L"}[source]
			return element.HTML("span")(attrs, antgo.Text(label))
		}})
	}
	return content.NewRegistry(defs...)
}
func SpinDefaultName(source string) string { return "go:spin-default-" + source + "@1" }
func spinDefaultRef(source string) (content.Ref, error) {
	r, err := SpinDefaultsRegistry()
	if err != nil {
		return content.Ref{}, err
	}
	return r.Ref(SpinDefaultName(source))
}
func spinDefaultProps(id, variant string) spin.Props {
	style := semantic.Style{"width": "40px", "height": "40px", "line-height": "36px", "font-size": "22px", "text-align": "center", "border": "2px solid currentColor", "border-radius": "50%"}
	if variant == "owned" {
		style = semantic.Style{"width": "240px", "height": "32px"}
	}
	return spin.Props{ID: id, Percent: option.Some(float64(37)), IndicatorStyle: style}
}
func SpinDefaults(variant string, update event.Binding[input.Change]) ([]Scenario, error) {
	provider, err := spinDefaultRef("provider")
	if err != nil {
		return nil, err
	}
	local, err := spinDefaultRef("local")
	if err != nil {
		return nil, err
	}
	cases := []templ.Component{spinDefaultCase("App 默认", spin.New(spinDefaultProps("spin-default-app", variant))), config.Provider(config.Props{ID: "spin-default-provider-scope", Spin: &config.SpinConfig{Indicator: content.Use(provider)}}, spinList(spinDefaultCase("Provider", spin.New(spinDefaultProps("spin-default-provider", variant))), spinDefaultCase("空 Provider", config.Provider(config.Props{Spin: &config.SpinConfig{}}, spin.New(spinDefaultProps("spin-default-provider-reset", variant))))))}
	p := spinDefaultProps("spin-default-local", variant)
	p.Indicator = content.Use(local)
	cases = append(cases, config.Provider(config.Props{Spin: &config.SpinConfig{Indicator: content.Use(provider)}}, spinDefaultCase("局部 L", spin.New(p))))
	p = spinDefaultProps("spin-default-local-null", variant)
	p.Indicator = content.Null()
	cases = append(cases, config.Provider(config.Props{Spin: &config.SpinConfig{Indicator: content.Use(provider)}}, spinDefaultCase("局部 null", spin.New(p))))
	blocks := []templ.Component{}
	for _, item := range []struct {
		name string
		node content.Node
	}{{"false", content.Bool(false)}, {"zero", content.Number(0)}, {"empty", content.Text("")}, {"true", content.Bool(true)}, {"text", content.Text("text")}} {
		p = spinDefaultProps("spin-default-local-"+item.name, variant)
		p.Indicator = item.node
		p.Percent = option.Value[float64]{}
		blocks = append(blocks, config.Provider(config.Props{Spin: &config.SpinConfig{Indicator: content.Use(provider)}}, spinDefaultCase("局部 "+item.name, spin.New(p))))
	}
	for _, item := range []struct {
		name string
		node content.Node
	}{{"false", content.Bool(false)}, {"zero", content.Number(0)}, {"empty", content.Text("")}, {"null", content.Null()}} {
		p = spinDefaultProps("spin-default-provider-"+item.name, variant)
		p.Percent = option.Value[float64]{}
		blocks = append(blocks, config.Provider(config.Props{Spin: &config.SpinConfig{Indicator: item.node}}, spinDefaultCase("Provider "+item.name, spin.New(p))))
	}
	p = spinDefaultProps("spin-default-local-fragment", variant)
	p.EmptyIndicator = true
	blocks = append(blocks, spinDefaultCase("局部空元素", spin.New(p)), config.Provider(config.Props{Spin: &config.SpinConfig{EmptyIndicator: true}}, spinDefaultCase("Provider 空元素", spin.New(spinDefaultProps("spin-default-provider-fragment", variant)))))
	loading := state.New("spin-default-loading", true)
	p = spinDefaultProps("spin-default-live", variant)
	p.Bind = state.Bind(loading)
	return []Scenario{
		{ID: "spin-default-priority", Title: "局部 → Provider → App", Description: "A/B 为 App 默认值，P 为 Provider，L 为局部根；空 Provider 清除父对象后仍回落 App。每个原生根收到 percent=37。", Wide: true, Content: spinList(cases...)},
		{ID: "spin-default-presence", Title: "显式值与合法空元素", Description: "false、0、空串、true 和文本均截断下层并显示默认加载点；null 继续查找。合法空元素不显示加载点。", Wide: true, Content: spinList(blocks...)},
		{ID: "spin-default-lifecycle", Title: "有限内容与生命周期", Description: "切换加载会释放指示器中的控件并在重新显示时创建新实例；App=owned 演示独立草稿。Go 有限内容在 SSR 准备一次，真正 HTTP 懒生成仍待实现。", Wide: true, Content: spinList(button.New(button.Props{ID: "spin-default-toggle", OnClick: event.Do[button.Click](state.Toggle(loading))}, antgo.Text("切换加载")), spin.New(p))},
		{ID: "spin-default-region-demo", Title: "App 与 Region", Description: "输入 same / provider / empty / local / fragment / bad；区域按当前 App 恢复独立默认值，草稿保持。", Wide: true, Content: spinList(input.New(input.Props{ID: "spin-default-request", OnChange: update, Placeholder: "same / provider / empty / local / fragment / bad"}), antgo.Region("spin-default-region", SpinDefaultsRegion("same", variant)))},
		{ID: "spin-default-theme-demo", Title: "局部主题", Description: "只切换本演示的主题，App 默认来源保持；文档外壳维持默认。", Wide: true, Content: config.Provider(config.Props{ID: "spin-default-theme", Theme: &theme.Config{}}, themePanel("spin-default-theme-panel", "Spin App 默认", themeButton("spin-default-theme-normal", "默认", config.SetTheme("spin-default-theme", theme.Config{})), themeButton("spin-default-theme-dark", "暗色", config.SetTheme("spin-default-theme", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("spin-default-theme-compact", "紧凑", config.SetTheme("spin-default-theme", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})), spin.New(spinDefaultProps("spin-default-themed", variant))))},
	}, nil
}
func SpinDefaultsRegion(mode, variant string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := spinDefaultProps("spin-default-kept", variant)
		var defaults *config.SpinConfig
		switch mode {
		case "provider":
			ref, err := spinDefaultRef("provider")
			if err != nil {
				return err
			}
			defaults = &config.SpinConfig{Indicator: content.Use(ref)}
		case "empty":
			defaults = &config.SpinConfig{}
		case "local":
			ref, err := spinDefaultRef("local")
			if err != nil {
				return err
			}
			p.Indicator = content.Use(ref)
		case "fragment":
			p.EmptyIndicator = true
		case "bad":
			return fmt.Errorf("spin defaults: intentional failed Region")
		}
		draft := state.New("spin-default-body-value", "保留正文草稿")
		return config.Provider(config.Props{Spin: defaults}, spinDefaultsVersion(mode),
			input.New(input.Props{ID: "spin-default-draft", Bind: state.Bind(draft), Attrs: templ.Attributes{"aria-label": "区域草稿"}}),
			spin.New(p, input.New(input.Props{ID: "spin-default-body-draft", Bind: state.Bind(draft), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "加载正文同步草稿"}})),
		).Render(ctx, w)
	})
}
