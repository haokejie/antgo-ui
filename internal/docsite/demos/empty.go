package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/empty"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	emptydemo "github.com/haokejie/antgo-ui/internal/docsite/demos/showcase/empty"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"sync"
)

const EmptyContentName = "go:empty-illustration@1"

var docContentRegistry = sync.OnceValues(newDocContentRegistry)

func DocContentRegistry() (*content.Registry, error) { return docContentRegistry() }

func newDocContentRegistry() (*content.Registry, error) {
	definitions := []content.Definition{tabsProviderDefinition("addIcon", "PADD"), tabsProviderDefinition("removeIcon", "PDEL"), tabsProviderDefinition("moreIcon", "PMORE"), tabsProviderDefinition("more", "PMORE"), content.Definition{Name: spinRootName, Root: SpinRegisteredIndicator}, content.Definition{Name: EmptyContentName, Content: emptyRegisteredImage()}, content.Definition{Name: tagCloseRootName, Root: tagRegisteredClose}, inputProviderIconDefinition()}
	definitions = append(definitions, emptydemo.EmptyContent())
	for name, icon := range providerIcons {
		definitions = append(definitions, content.Definition{Name: "go:icon-" + name + "@1", Content: icon()})
	}
	textareaDefinitions, err := textarea73ContentDefinitions()
	if err != nil {
		return nil, err
	}
	definitions = append(definitions, textareaDefinitions...)
	passwordDefinitions, err := password72ContentDefinitions()
	if err != nil {
		return nil, err
	}
	searchDefinitions, err := search70ContentDefinitions()
	if err != nil {
		return nil, err
	}
	return content.NewRegistry(append(definitions, append(searchDefinitions, passwordDefinitions...)...)...)
}
func emptyTheme(algorithm theme.Algorithm) theme.Config {
	return theme.Config{Algorithm: []theme.Algorithm{algorithm}, CSSVar: &theme.CSSVar{Prefix: option.Some("EmptyBrand"), Key: "empty-brand"}}
}
func EmptyRegion(mode string) templ.Component {
	p := empty.Props{ID: "empty-region-target"}
	switch mode {
	case "simple":
		p.Image = empty.PresentedImageSimple()
	case "url":
		p.Image = content.Text("/static/empty-illustration.svg")
	case "hidden":
		p.Image = content.Bool(false)
		p.Description = content.Bool(false)
	case "zero":
		p.Description = content.Number(0)
	}
	node := empty.New(p, input.New(input.Props{ID: "empty-region-draft", DefaultValue: option.Some("保留草稿"), Attrs: templ.Attributes{"aria-label": "空状态区域草稿"}}))
	if mode == "local" {
		return config.Provider(config.Props{ID: "empty-region-local", PrefixCls: "local", Locale: locale.EnUS(), Theme: &theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("LocalEmpty"), Key: "local-empty"}}}, node)
	}
	return node
}
func Empty(ref content.Ref, update event.Binding[input.Change], dom event.Binding[event.DOMEvent]) []Scenario {
	parent := &config.EmptyConfig{Config: semantic.Config{Class: "empty-provider-class", Styles: semantic.Styles{"image": {"height": "52px"}, "description": {"letter-spacing": "1px"}}}, Image: content.Use(ref)}
	raw := func(info semantic.Info) semantic.Slots {
		p := info.Props.(empty.Props)
		name := "raw-unset"
		if p.Image.IsSet() {
			name = "raw-set"
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": name, "description": "empty-local-description"}, Styles: semantic.Styles{"root": {"outline-offset": "6px"}, "image": {"height": "66px"}}}
	}
	return []Scenario{
		{ID: "empty-basic-demo", Title: "默认与简洁插图", Description: "内置图跟随主题；简洁预设带 normal 间距。单独渲染相同 SVG 不改变布局身份。", Wide: true, Content: antgo.Group(empty.New(empty.Props{ID: "empty-default"}), empty.New(empty.Props{ID: "empty-simple", Image: empty.PresentedImageSimple()}), empty.New(empty.Props{ID: "empty-simple-view", Image: content.View(empty.SimpleImage())}))},
		{ID: "empty-custom-demo", Title: "图片、Go 内容与操作", Description: "字符串作为图片地址，Go/templ 内容保留原有节点；说明与页脚可以组合按钮。", Wide: true, Content: antgo.Group(empty.New(empty.Props{ID: "empty-url", Image: content.Text("/static/empty-illustration.svg"), Description: content.Text("没有匹配的项目")}, button.New(button.Props{ID: "empty-create", Type: button.Primary}, antgo.Text("创建项目"))), empty.New(empty.Props{ID: "empty-custom", Image: content.View(emptyRegisteredImage()), Description: content.View(emptyCustomDescription())}))},
		{ID: "empty-presence-demo", Title: "空值与内容存在性", Description: "省略说明使用语言包；false/null/空字符串隐藏说明，数值 0 保留。true 和空片段保留空包装。", Wide: true, Content: emptyPresence()},
		{ID: "empty-provider-demo", Title: "配置继承与重置", Description: "Provider 的 Empty 对象整体替换。图片使用应用注册引用，跨 Region 恢复；显式 false 不继承图片。", Wide: true, Content: config.Provider(config.Props{ID: "empty-parent", Empty: parent}, empty.New(empty.Props{ID: "empty-inherited"}), empty.New(empty.Props{ID: "empty-local-image", Image: content.Bool(false)}), config.Provider(config.Props{ID: "empty-reset", Empty: &config.EmptyConfig{}}, empty.New(empty.Props{ID: "empty-provider-reset"})), config.Provider(config.Props{ID: "empty-inherit-false", Theme: &theme.Config{Inherit: option.Some(false)}}, empty.New(empty.Props{ID: "empty-config-retained", Class: "demo-local-surface"})))},
		{ID: "empty-semantic-demo", Title: "语义样式与原始 Props", Description: "函数读取原始 Props。普通 Style 最后覆盖 root；弃用 ImageStyle 的优先级低于所有 image 语义样式。", Wide: true, Content: config.Provider(config.Props{ID: "empty-semantic-provider", Empty: &config.EmptyConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"root": "empty-provider-semantic"}, Style: semantic.Style{"outline-offset": "3px"}, Styles: semantic.Styles{"root": {"outline-offset": "2px"}, "image": {"height": "54px"}}}}}, empty.New(empty.Props{ID: "empty-semantics", Style: semantic.Style{"outline-offset": "8px"}, Styles: semantic.Styles{"root": {"outline-offset": "4px"}}, ResolveSemantic: raw}), empty.New(empty.Props{ID: "empty-deprecated", ImageStyle: semantic.Style{"height": "120px"}}))},
		{ID: "empty-nested-demo", Title: "嵌套内容的样式边界", Description: "语义样式只作用当前 Empty 的直接部位。外层语义样式不会改写内层 Empty；normal/small 的结构后代规则保留原生行为。", Wide: true, Content: antgo.Group(empty.New(empty.Props{ID: "empty-nested-outer", Image: content.Bool(false), Description: content.Text("外层说明"), Styles: semantic.Styles{"image": {"height": "30px"}, "description": {"font-weight": "600"}, "footer": {"margin-top": "28px"}}}, empty.New(empty.Props{ID: "empty-nested-inner"}, antgo.Text("内层页脚"))),
			empty.New(empty.Props{ID: "empty-nested-normal", Image: empty.PresentedImageSimple(), Description: content.Text("normal 结构规则")}, empty.New(empty.Props{ID: "empty-normal-inner"})),
			empty.New(empty.Props{ID: "empty-nested-small", Class: "ant-empty-small", Description: content.Text("small 结构规则")}, empty.New(empty.Props{ID: "empty-small-inner"})))},
		{ID: "empty-locale-demo", Title: "语言、标题和 RTL", Description: "SVG 标题来自语言包，URL 的 alt 来自字符串说明。RTL 保留宿主方向，不附加额外几何规则。", Wide: true, Content: antgo.Group(config.Provider(config.Props{ID: "empty-en", Locale: locale.EnUS()}, empty.New(empty.Props{ID: "empty-english", Description: content.Text("Custom description")})), config.Provider(config.Props{ID: "empty-rtl", Direction: config.RTL}, emptyRTL()), emptyHost())},
		{ID: "empty-size-demo", Title: "尺寸与全局配色隔离", Description: "Empty 没有 Size 参数。组件 token 可调整几何与透明度，SVG 颜色始终取全局 token；small 类为消费组件预留。", Wide: true, Content: antgo.Group(config.Provider(config.Props{ID: "empty-size-small", ComponentSize: config.Small}, empty.New(empty.Props{ID: "empty-size-independent"})), empty.New(empty.Props{ID: "empty-small", Class: "ant-empty-small", Image: empty.PresentedImageSimple()}), config.Provider(config.Props{ID: "empty-component-override", Theme: &theme.Config{Components: map[string]theme.Component{"Empty": {Token: theme.Token{"controlHeightLG": 64, "opacityImage": .25, "colorFill": "#ff0000", "colorBgContainer": "#00ff00"}}}}}, empty.New(empty.Props{ID: "empty-overridden"})))},
		{ID: "empty-events-demo", Title: "原生属性、Ref 与事件", Description: "Ref.ID 定位实际 div。ARIA、role、title 与原生事件快照沿用公共约定。", Content: antgo.Group(empty.New(empty.Props{Ref: empty.NewRef("empty-native-root"), Image: empty.PresentedImageSimple(), Attrs: templ.Attributes{"role": "status", "tabindex": 0, "aria-label": "空状态原生根", "title": "Empty root"}, Events: event.DOMEvents{{Type: "click", Binding: dom}, {Type: event.Focus, Binding: dom}}}), input.New(input.Props{ID: "empty-dom-result", ReadOnly: true, Bind: state.Bind(state.New("empty-dom-result", "")), Attrs: templ.Attributes{"aria-label": "Empty 事件快照"}}))},
		{ID: "empty-theme-demo", Title: "动态主题与区域更新", Description: "切换主题同时更新 SVG 与布局。输入 default/simple/url/hidden/zero/local 更新内容，Provider 注册图片和草稿在成功刷新中恢复。", Wide: true, Content: config.Provider(config.Props{ID: "empty-dynamic-scope", Empty: &config.EmptyConfig{Image: content.Use(ref)}, Theme: func() *theme.Config { v := emptyTheme(theme.DefaultAlgorithm); return &v }()}, themePanel("empty-theme-panel", "Empty · 主题与内容", themeButton("empty-theme-default", "默认", config.SetTheme("empty-dynamic-scope", emptyTheme(theme.DefaultAlgorithm))), themeButton("empty-theme-dark", "暗色", config.SetTheme("empty-dynamic-scope", emptyTheme(theme.DarkAlgorithm))), themeButton("empty-theme-compact", "紧凑", config.SetTheme("empty-dynamic-scope", emptyTheme(theme.CompactAlgorithm))), themeButton("empty-theme-palette", "全局配色", config.SetToken(config.TokenTarget{Scope: "empty-dynamic-scope", Name: "colorFill"}, "rgba(100, 200, 50, 0.4)")), empty.New(empty.Props{ID: "empty-live-default", Image: empty.PresentedImageDefault()}), empty.New(empty.Props{ID: "empty-live-simple", Image: empty.PresentedImageSimple()}), input.New(input.Props{ID: "empty-region-editor", DefaultValue: option.Some("default"), OnChange: update, Attrs: templ.Attributes{"aria-label": "空状态区域内容"}}), antgo.Region("empty-editor-region", EmptyRegion("default"))))},
	}
}
