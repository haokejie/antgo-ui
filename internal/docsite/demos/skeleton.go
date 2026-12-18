package demos

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/skeleton"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

func SkeletonRegion(mode string) templ.Component {
	if mode == "nested" {
		return skeletonScopedActive("-region")
	}
	p := skeleton.Props{ID: "skeleton-live", Active: true, Avatar: true}
	if mode == "ready" {
		p.Loading = option.Some(false)
	}
	if mode == "bad" {
		p.Styles = semantic.Styles{"title": {"color": "red;display:none"}}
	}
	if mode == "node" {
		return skeleton.Node(skeleton.ElementProps{ID: "skeleton-live-node", Active: true}, icons.DotChartOutlined())
	}
	if mode == "image" {
		return skeleton.Image(skeleton.ElementProps{ID: "skeleton-live-image", Active: true})
	}
	node := skeleton.New(p, input.New(input.Props{ID: "skeleton-draft", DefaultValue: option.Some("草稿内容"), Attrs: templ.Attributes{"aria-label": "加载后草稿"}}))
	if mode == "local" {
		return config.Provider(config.Props{ID: "skeleton-region-local", PrefixCls: "local", Skeleton: &semantic.Config{Styles: semantic.Styles{"title": {"height": "22px"}}}}, node)
	}
	return node
}
func skeletonTheme(algorithm theme.Algorithm) theme.Config {
	return theme.Config{Algorithm: []theme.Algorithm{algorithm}, CSSVar: &theme.CSSVar{Prefix: option.Some("SkeletonBrand"), Key: "skeleton-brand"}}
}

func skeletonScopedActive(suffix string) templ.Component {
	scoped := func(id, from, to string) config.Props {
		return config.Props{ID: id, Theme: &theme.Config{
			CSSVar:     &theme.CSSVar{Prefix: option.Some(id), Key: id},
			Components: map[string]theme.Component{"Skeleton": {Token: theme.Token{"gradientFromColor": from, "gradientToColor": to}}},
		}}
	}
	return config.Provider(scoped("skeleton-warm"+suffix, "#a01020", "#fab089"),
		skeleton.Node(skeleton.ElementProps{ID: "skeleton-scoped-outer" + suffix, Active: true, Style: semantic.Style{"width": "260px", "height": "120px"}},
			config.Provider(scoped("skeleton-cool"+suffix, "#104fc4", "#80d1fb"),
				skeleton.Button(skeleton.ElementProps{ID: "skeleton-scoped-inner" + suffix}),
				skeleton.Button(skeleton.ElementProps{ID: "skeleton-scoped-inner-active" + suffix, Active: true}),
			),
		),
	)
}

func Skeleton(update event.Binding[input.Change]) []Scenario {
	raw := func(info semantic.Info) semantic.Slots {
		p := info.Props.(skeleton.Props)
		name := "skeleton-merged-defaults"
		if p.Avatar != false || p.Title != true || p.Paragraph != true || p.Loading.IsSet() {
			name = "skeleton-custom-presence"
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": name}, Styles: semantic.Styles{"root": {"outline-offset": "7px"}, "title": {"width": "70%"}}}
	}
	return []Scenario{
		{ID: "skeleton-basic-demo", Title: "标题、段落与头像", Description: "主体默认显示标题和三行段落；头像改变默认宽度与行数，Round 仅改变标题和段落圆角。", Wide: true, Content: skeletonBasic()},
		{ID: "skeleton-presence-demo", Title: "加载状态与透明内容", Description: "Loading 省略时显示骨架；Some(false) 或 Null 直接输出子内容，且不占用消失根的 ID。隐藏内容不执行。", Wide: true, Content: skeletonPresence()},
		{ID: "skeleton-width-demo", Title: "行数、宽度与零值", Description: "Title 宽度接受数字或 CSS 字符串；Paragraph 标量只作用最后一行，数组逐行指定。0 宽度和 0 行均保留。", Wide: true, Content: skeletonWidths()},
		{ID: "skeleton-elements-demo", Title: "独立占位元素", Description: "Avatar、Button、Input、Image、Node 使用同一 Skeleton 主题。Button/Input 是 div 与 span 占位，不是真实控件；Node 默认无图标。", Wide: true, Content: skeletonElements()},
		{ID: "skeleton-provider-demo", Title: "Provider 与尺寸边界", Description: "Skeleton 对象整体替换且只作用主体。独立 Avatar/Button/Input 继承 componentSize；Node/Image 和主体头像有自己的尺寸规则。", Wide: true, Content: config.Provider(config.Props{ID: "skeleton-provider", ComponentSize: config.Small, Skeleton: &semantic.Config{Class: "skeleton-provider-class", Styles: semantic.Styles{"title": {"height": "20px"}}}}, skeletonHost(skeleton.New(skeleton.Props{ID: "skeleton-inherited", Avatar: true}), skeleton.Avatar(skeleton.ElementProps{ID: "skeleton-independent-avatar"}), skeleton.Button(skeleton.ElementProps{ID: "skeleton-independent-button"}), skeleton.Input(skeleton.ElementProps{ID: "skeleton-independent-input"}), config.Provider(config.Props{ID: "skeleton-provider-reset", Skeleton: &semantic.Config{}}, skeleton.New(skeleton.Props{ID: "skeleton-reset"}))))},
		{ID: "skeleton-semantic-demo", Title: "语义样式与优先级", Description: "主体函数读取补齐 Avatar/Title/Paragraph 的 Props。普通 Style 最后覆盖 root；独立元素普通 Style 落在 content。内部对象 Style 被主体语义样式覆盖。", Wide: true, Content: config.Provider(config.Props{ID: "skeleton-semantic-provider", Skeleton: &semantic.Config{Style: semantic.Style{"outline-offset": "3px"}, Styles: semantic.Styles{"root": {"outline-offset": "2px"}, "title": {"height": "19px"}}}}, skeletonHost(skeleton.New(skeleton.Props{ID: "skeleton-semantics", ResolveSemantic: raw, Style: semantic.Style{"outline-offset": "9px"}}), skeleton.New(skeleton.Props{ID: "skeleton-object-styles", Avatar: skeleton.AvatarConfig{Class: option.Some("avatar-object"), Style: semantic.Style{"width": "999px"}}, Title: skeleton.TitleConfig{Class: option.Some("title-object"), Style: semantic.Style{"height": "999px"}}, Paragraph: skeleton.ParagraphConfig{Class: option.Some("paragraph-object"), Style: semantic.Style{"height": "999px"}}, ClassNames: semantic.ClassNames{"avatar": "avatar-semantic", "title": "title-semantic", "paragraph": "paragraph-semantic"}, Styles: semantic.Styles{"avatar": {"width": "42px"}, "title": {"height": "18px"}}}), skeleton.Avatar(skeleton.ElementProps{ID: "skeleton-element-styles", Size: 20, Styles: semantic.Styles{"root": {"padding": "5px"}, "content": {"width": "24px"}}, Style: semantic.Style{"width": "30px"}})))},
		{ID: "skeleton-nested-demo", Title: "嵌套内容与布局上下文", Description: "嵌套 Node 的语义样式只作用自己拥有的 content；已加载内容保持 Form 与 Compact 上下文，不增加布局包装。", Wide: true, Content: skeletonHost(skeleton.Node(skeleton.ElementProps{ID: "skeleton-nested-outer", Styles: semantic.Styles{"content": {"width": "220px", "height": "120px"}}}, skeleton.Node(skeleton.ElementProps{ID: "skeleton-nested-inner"}, icons.DotChartOutlined())), space.Compact(space.CompactProps{Size: config.Small}, skeleton.New(skeleton.Props{ID: "skeleton-transparent", Loading: option.Some(false)}, input.New(input.Props{ID: "skeleton-compact-input", Placeholder: "透明加载内容", Attrs: templ.Attributes{"aria-label": "紧凑加载内容"}})), button.New(button.Props{}, antgo.Text("确认"))))},
		{ID: "skeleton-nested-active-demo", Title: "前缀与动画边界", Description: "active 传播给相同组件前缀的后代，其他前缀保持独立；内部对象 PrefixCls 改名不会自动注册原结构样式。", Wide: true, Content: skeletonNestedActive()},
		{ID: "skeleton-host-demo", Title: "RTL 与宿主字体", Description: "主体 RTL 类不强制改写宿主方向；占位元素重置字号与字体，继承文字颜色和宿主行高。", Wide: true, Content: skeletonHostTypography()},
		{ID: "skeleton-audit-demo", Title: "固定上游样式向量", Description: "展开查看三种主题、尺寸与形状的独立占位矩阵；预期取固定 Ant Design 6.7.4 浏览器实测，不由本库生成。", Wide: true, Content: skeletonAudit()},
		{ID: "skeleton-theme-demo", Title: "动态主题与区域恢复", Description: "切换主题和组件 token；输入 loading/ready/node/image/local 切换真实区域。bad 演示错误响应保留原树与焦点。", Wide: true, Content: skeletonRegisteredHost(config.Provider(config.Props{ID: "skeleton-dynamic-scope", Theme: func() *theme.Config { v := skeletonTheme(theme.DefaultAlgorithm); return &v }()}, themePanel("skeleton-theme-panel", "Skeleton · 加载与主题", themeButton("skeleton-theme-default", "默认", config.SetTheme("skeleton-dynamic-scope", skeletonTheme(theme.DefaultAlgorithm))), themeButton("skeleton-theme-dark", "暗色", config.SetTheme("skeleton-dynamic-scope", skeletonTheme(theme.DarkAlgorithm))), themeButton("skeleton-theme-compact", "紧凑", config.SetTheme("skeleton-dynamic-scope", skeletonTheme(theme.CompactAlgorithm))), themeButton("skeleton-theme-motion", "关闭 motion", config.SetToken(config.TokenTarget{Scope: "skeleton-dynamic-scope", Name: "motion"}, false)), themeButton("skeleton-theme-token", "标题高度 22", config.SetToken(config.TokenTarget{Scope: "skeleton-dynamic-scope", Component: "Skeleton", Name: "titleHeight"}, 22)), skeletonHost(skeleton.New(skeleton.Props{ID: "skeleton-themed", Active: true, Round: true, Avatar: true})), input.New(input.Props{ID: "skeleton-region-editor", DefaultValue: option.Some("loading"), OnChange: update, Attrs: templ.Attributes{"aria-label": "骨架区域内容"}}), antgo.Region("skeleton-editor-region", SkeletonRegion("loading")))))},
	}
}

func skeletonAuditCases() templ.Component {
	items := []templ.Component{}
	for _, algo := range []struct {
		name string
		a    theme.Algorithm
	}{{"default", theme.DefaultAlgorithm}, {"dark", theme.DarkAlgorithm}, {"compact", theme.CompactAlgorithm}} {
		nodes := []templ.Component{}
		for _, kind := range []string{"Avatar", "Button", "Input"} {
			for _, size := range []string{"small", "middle", "medium", "large", "default"} {
				id := fmt.Sprintf("matrix-%s-%s-%s", algo.name, kind, size)
				p := skeleton.ElementProps{ID: "skeleton-audit-" + id, Size: size, Active: true}
				var node templ.Component
				switch kind {
				case "Avatar":
					node = skeleton.Avatar(p)
				case "Button":
					node = skeleton.Button(p)
				case "Input":
					node = skeleton.Input(p)
				}
				nodes = append(nodes, skeletonAuditCell(id, node))
			}
		}
		nodes = append(nodes, skeletonAuditCell("theme-"+algo.name, skeleton.New(skeleton.Props{ID: "skeleton-audit-theme-" + algo.name, Avatar: true, Active: true, Round: true})))
		items = append(items, config.Provider(config.Props{ID: "skeleton-audit-scope-" + algo.name, Theme: &theme.Config{Algorithm: []theme.Algorithm{algo.a}}}, nodes...))
	}
	for _, shape := range []string{"circle", "square", "round", "default"} {
		for _, size := range []string{"small", "medium", "large"} {
			id := "button-" + shape + "-" + size
			items = append(items, skeletonAuditCell(id, skeleton.Button(skeleton.ElementProps{ID: "skeleton-audit-" + id, Shape: shape, Size: size})))
		}
	}
	for _, shape := range []string{"circle", "square"} {
		for _, size := range []int{0, 20, 49} {
			id := fmt.Sprintf("avatar-%s-%d", shape, size)
			items = append(items, skeletonAuditCell(id, skeleton.Avatar(skeleton.ElementProps{ID: "skeleton-audit-" + id, Shape: shape, Size: size})))
		}
	}
	return antgo.Group(items...)
}

func skeletonSemanticDefinition() semantic.Definition {
	return semantic.Definition{Name: "go:skeleton-provider@1", Component: "Skeleton", Resolve: func(info semantic.Info) semantic.Slots {
		p := info.Props.(skeleton.Props)
		name := "skeleton-registered-defaults"
		if p.Title != true || p.Paragraph != true {
			name = "skeleton-registered-custom"
		}
		return semantic.Slots{ClassNames: semantic.ClassNames{"root": name}, Styles: semantic.Styles{"title": {"outline-offset": "11px"}}}
	}}
}
func skeletonRegisteredHost(child templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		registry, err := SwitchSemanticRegistry()
		if err != nil {
			return err
		}
		ref, err := registry.Ref("go:skeleton-provider@1")
		if err != nil {
			return err
		}
		return config.Provider(config.Props{ID: "skeleton-registered-provider", Skeleton: &semantic.Config{Resolve: ref}}, child).Render(ctx, w)
	})
}
