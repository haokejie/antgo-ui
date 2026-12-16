package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
)

func DividerRegion(title string) templ.Component {
	return divider.New(divider.Props{ID: "divider-region-target", Styles: semantic.Styles{"content": {"color": "var(--ant-color-text)"}}}, antgo.Text(title))
}
func dividerTheme(algorithms ...theme.Algorithm) theme.Config {
	return theme.Config{Algorithm: algorithms, CSSVar: &theme.CSSVar{Prefix: option.Some("DividerBrand"), Key: "divider-theme"}, Components: map[string]theme.Component{"Divider": {Token: theme.Token{"textPaddingInline": "1.5em", "orientationMargin": 0.1, "verticalMarginInline": 12}}}}
}
func Dividers(update event.Binding[input.Change]) []Scenario {
	return []Scenario{
		{ID: "divider-basic", Title: "分割内容", Description: "水平分割线可搭配居中或靠边标题。空内容使用根元素作为 rail。", Wide: true, Content: antgo.Group(
			antgo.Text("内容之间保留清晰的层次。"), divider.New(divider.Props{ID: "divider-empty", Size: config.Large}),
			divider.New(divider.Props{ID: "divider-center"}, antgo.Text("居中标题")),
			divider.New(divider.Props{ID: "divider-start", TitlePlacement: divider.Start}, antgo.Text("靠近起点")),
			divider.New(divider.Props{ID: "divider-end", TitlePlacement: divider.End}, antgo.Text("靠近终点")),
		)},
		{ID: "divider-variants", Title: "线型与正文标题", Description: "支持 solid、dashed、dotted；Plain 使用正文的字号、字重和颜色。", Content: antgo.Group(
			divider.New(divider.Props{ID: "divider-dashed", Variant: divider.Dashed}, antgo.Text("虚线")),
			divider.New(divider.Props{ID: "divider-dotted", Variant: divider.Dotted}, antgo.Text("点线")),
			divider.New(divider.Props{ID: "divider-plain", Plain: true}, antgo.Text("正文标题")),
		)},
		{ID: "divider-sizes", Title: "水平间距", Description: "未指定尺寸保留上游默认：无标题间距为 24px；带标题为 16px。Small 为 8px，Medium 为 16px。", Content: antgo.Group(
			divider.New(divider.Props{ID: "divider-small", Size: config.Small}, antgo.Text("Small")),
			divider.New(divider.Props{ID: "divider-medium", Size: config.Medium}, antgo.Text("Medium")),
			divider.New(divider.Props{ID: "divider-large", Size: config.Large}, antgo.Text("Large")),
		)},
		{ID: "divider-vertical", Title: "行内分隔", Description: "垂直线用于行内内容。Orientation 优先于 Vertical，再取兼容 Type；垂直模式隐藏标题。", Content: dividerVerticalDemo()},
		{ID: "divider-rtl", Title: "方向与标题位置", Description: "配置方向控制 Left/Right 的逻辑归一；实际排列沿 DOM dir 继承，本例显式 dir=rtl。", Wide: true, Content: config.Provider(config.Props{ID: "divider-rtl-scope", Direction: config.RTL},
			divider.New(divider.Props{ID: "divider-rtl-start", TitlePlacement: divider.Start, Attrs: templ.Attributes{"dir": "rtl"}}, antgo.Text("Start · 右侧")),
			divider.New(divider.Props{ID: "divider-rtl-left", TitlePlacement: divider.Left, Attrs: templ.Attributes{"dir": "rtl"}}, antgo.Text("Left · 左侧")),
		)},
		{ID: "divider-semantic", Title: "语义样式与配置继承", Description: "Root、Rail、Content 分别设置样式，函数可读取已合并的 Props。普通 Style 最后覆盖。", Wide: true, Content: config.Provider(config.Props{ID: "divider-semantic-scope", Divider: &semantic.Config{Class: "divider-provider", Style: semantic.Style{"border-color": "#722ed1"}, Styles: semantic.Styles{"rail": {"border-color": "#722ed1"}, "content": {"color": "#722ed1"}}}},
			divider.New(divider.Props{ID: "divider-semantic-target", TitlePlacement: divider.Start, ResolveSemantic: func(info semantic.Info) semantic.Slots {
				p := info.Props.(divider.Props)
				return semantic.Slots{ClassNames: semantic.ClassNames{"content": "resolved-" + string(p.TitlePlacement)}, Styles: semantic.Styles{"content": {"padding-inline": "20px"}}}
			}}, antgo.Text("自定义标题")),
			divider.New(divider.Props{ID: "divider-style-priority", Dashed: true, Styles: semantic.Styles{"root": {"font-size": "22px", "font-weight": "600", "margin": "8px"}, "rail": {"border-top-style": "double", "border-top-width": "3px"}}, Style: semantic.Style{"font-size": "30px", "font-weight": "300", "margin": "3px"}}, antgo.Text("根与线条覆盖")),
			divider.New(divider.Props{ID: "divider-semantic-empty", ClassNames: semantic.ClassNames{"rail": "root-is-rail"}, Styles: semantic.Styles{"root": {"border-color": "red"}, "rail": {"border-color": "blue"}}, Style: semantic.Style{"border-color": "green"}}),
		)},
		{ID: "divider-contract", Title: "参数优先级与兼容入口", Description: "方向和标题位置分别控制，弃用边距仍可被语义样式覆盖。templ 直接提供标题内容。", Wide: true, Content: antgo.Group(
			divider.New(divider.Props{ID: "divider-priority", Orientation: divider.Horizontal, Vertical: option.Some(true), Type: divider.Vertical}, antgo.Text("Orientation 优先")),
			divider.New(divider.Props{ID: "divider-vertical-title", Orientation: divider.Vertical}, antgo.Text("垂直隐藏标题")),
			divider.New(divider.Props{ID: "divider-margin", TitlePlacement: divider.Start, OrientationMargin: option.Some("12")}, antgo.Text("12px 边距")),
			divider.New(divider.Props{ID: "divider-margin-override", TitlePlacement: divider.End, OrientationMargin: option.Some("12"), Styles: semantic.Styles{"content": {"margin-inline-end": "24px"}}}, antgo.Text("语义覆盖为 24px")),
			divider.New(divider.Props{ID: "divider-both", Dashed: true, Variant: divider.Dotted}, antgo.Text("标题轨道保留 Dashed")),
			divider.New(divider.Props{Ref: divider.NewRef("divider-native"), PrefixCls: "paper", Class: "caller", RootClass: "root-caller", Attrs: templ.Attributes{"title": "Native Divider", "tabindex": 0}}, antgo.Text("自定义前缀")),
			divider.New(divider.Props{ID: "divider-zero"}, antgo.Text("0")),
			dividerTemplTitle(),
		)},
		{ID: "divider-presence", Title: "标题存在性与数字边距", Description: "Title 使用 content.Node 区分 true、0 与空 fragment；数字边距保留数值 CSS 长度分支。", Content: antgo.Group(
			divider.New(divider.Props{ID: "divider-title-true", Title: content.Bool(true)}),
			divider.New(divider.Props{ID: "divider-title-number", Title: content.Number(0)}),
			divider.New(divider.Props{ID: "divider-title-fragment", Title: content.View(templ.NopComponent)}),
			divider.New(divider.Props{ID: "divider-margin-number", Title: content.Text("数字 2.5px"), TitlePlacement: divider.Start, OrientationMarginNumber: option.Some(2.5)}),
		)},
		{ID: "divider-cssom", Title: "层叠样式与空值清除", Description: "Provider 的 shorthand 与局部长属性按声明位置合并，空值在浏览器 CSSOM 中真实清除。", Content: config.Provider(config.Props{Divider: &semantic.Config{Style: semantic.Style{"background": "red"}}},
			divider.New(divider.Props{ID: "divider-cssom-clear", Title: content.Text("背景颜色已清除"), Styles: semantic.Styles{"root": {"background-color": ""}}}),
		)},
		{ID: "divider-zero-runtime", Title: "显式静态样式", Description: "ZeroRuntime 停止组件结构样式 hook；divider.Styles() 显式加载静态默认前缀 CSS，变量与语义样式继续生效。", Content: antgo.Group(
			divider.Styles(),
			config.Provider(config.Props{ID: "divider-static-scope", Theme: &theme.Config{Hashed: option.Some(false), ZeroRuntime: option.Some(true)}}, divider.New(divider.Props{ID: "divider-static-sample", Title: content.Text("静态结构样式")})),
		)},
		{ID: "divider-theme-demo", Title: "动态主题与区域更新", Description: "公开组件变量驱动间距，切换算法保留同一个分割线。输入标题通过 Go 更新区域。", Wide: true, Content: config.Provider(config.Props{ID: "divider-dynamic-scope", Theme: func() *theme.Config { v := dividerTheme(theme.DefaultAlgorithm); return &v }()}, themePanel("divider-theme-panel", "Divider · 主题与内容",
			themeButton("divider-theme-default", "默认", config.SetTheme("divider-dynamic-scope", dividerTheme(theme.DefaultAlgorithm))),
			themeButton("divider-theme-dark", "暗色", config.SetTheme("divider-dynamic-scope", dividerTheme(theme.DarkAlgorithm))),
			themeButton("divider-theme-compact", "紧凑", config.SetTheme("divider-dynamic-scope", dividerTheme(theme.CompactAlgorithm))),
			themeButton("divider-theme-dark-compact", "暗色紧凑", config.SetTheme("divider-dynamic-scope", dividerTheme(theme.DarkAlgorithm, theme.CompactAlgorithm))),
			divider.New(divider.Props{ID: "divider-themed", TitlePlacement: divider.Start}, antgo.Text("主题标题")),
			input.New(input.Props{ID: "divider-editor", DefaultValue: option.Some("可更新标题"), OnChange: update, Attrs: templ.Attributes{"aria-label": "分割线标题"}}),
			antgo.Region("divider-editor-region", DividerRegion("可更新标题")),
		))},
	}
}
