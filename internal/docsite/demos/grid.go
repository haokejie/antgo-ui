package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

const GridReplyModel = "grid-screen-reply"

func gridCell(id, label string, p grid.ColProps) templ.Component {
	p.ID = id
	return grid.Col(p, gridTile(label))
}
func GridRegion(mode, cell string, callbacks ...event.Binding[grid.Screens]) templ.Component {
	if mode == "local500" || mode == "local600" {
		min := 500
		if mode == "local600" {
			min = 600
		}
		return config.Provider(config.Props{ID: "grid-profile-" + cell, Theme: &theme.Config{Token: theme.Token{"screenXSMax": min - 1, "screenSMMin": min, "screenSM": 600}}}, gridCell("grid-live-"+cell, "局部数值媒体", grid.ColProps{PrefixCls: "tentative-col", XS: 6, SM: 12}))
	}
	p := grid.ColProps{ID: "grid-live-" + cell, Key: key.String("grid-live-" + cell), Flex: "auto"}
	if mode == "ordered" || mode == "ordered-again" {
		p.Flex = 2
		p.Style = semantic.Style{"padding-inline-start": "", "flex-grow": ""}
	}
	if mode == "bad" {
		p.Style = semantic.Style{"padding": "1px;display:none"}
	}
	if mode == "span" {
		p.Flex = nil
		p.Span = 12
	}
	child := grid.Col(p, input.New(input.Props{ID: "grid-draft-" + cell, Key: key.String("grid-draft-" + cell), DefaultValue: option.Some("保留草稿"), Attrs: templ.Attributes{"aria-label": "栅格区域草稿 " + cell}}))
	if mode == "ordered" || mode == "ordered-again" {
		return gridOrderedRow("grid-ordered-"+cell, child)
	}
	if mode == "nested" {
		return grid.Row(grid.RowProps{ID: "grid-nested-" + cell}, child)
	}
	if mode == "observer" {
		var callback event.Binding[grid.Screens]
		if len(callbacks) > 0 {
			callback = callbacks[0]
		}
		return antgo.Group(child, grid.Observe(grid.ObserveProps{ID: "grid-region-observer-" + cell, OnChange: callback}))
	}
	return child
}
func GridCache(generation string) templ.Component {
	return gridSurface(grid.Row(grid.RowProps{ID: "grid-cache-row", Key: key.String("grid-cache-row:" + generation), Class: "grid-caller", Gutter: grid.Responsive[any]{grid.XS: 8, grid.SM: 24}, Align: grid.Responsive[string]{grid.XS: "top", grid.SM: "bottom"}}, gridCell("grid-cache-col", "SM 12 / XS 6", grid.ColProps{PrefixCls: "cache-col", XS: 6, SM: 12})))
}
func gridOrderedRow(id string, children ...templ.Component) templ.Component {
	return grid.Row(grid.RowProps{ID: id, Gutter: grid.Responsive[any]{grid.XS: 8, grid.MD: 24}, Wrap: option.Some(false), Style: semantic.Style{"margin-inline-start": ""}}, children...)
}
func gridOrderedStyles() templ.Component {
	return gridSurface(gridOrderedRow("grid-ordered-static", grid.Col(grid.ColProps{ID: "grid-ordered-static-col", Flex: 2, Style: semantic.Style{"padding-inline-start": "", "flex-grow": ""}}, antgo.Text("清除单侧间距与 flex-grow，保留其它计算声明"))))
}
func GridGapRegion(mode string) templ.Component {
	style := semantic.Style{"gap": "3px"}
	if mode == "string" {
		style["row-gap"] = "12px"
	}
	return grid.Row(grid.RowProps{ID: "grid-gap-row", Key: key.String("grid-gap-row"), Gutter: [2]any{0, 12}, Style: style}, grid.Col(grid.ColProps{ID: "grid-gap-a", Span: 24}, antgo.Text("A")), grid.Col(grid.ColProps{ID: "grid-gap-b", Span: 24}, antgo.Text("B")))
}
func gridGapStyles(update event.Binding[input.Change]) templ.Component {
	return gridStack(input.New(input.Props{ID: "grid-gap-editor", DefaultValue: option.Some("number"), OnChange: update, Attrs: templ.Attributes{"aria-label": "row-gap source"}}), gridSurface(antgo.Region("grid-gap-region", GridGapRegion("number"))))
}
func GridResetAudit() templ.Component {
	return gridResetAuditHost(gridResetStyles(true))
}
func gridResetStyles(audit bool) templ.Component {
	controls := func(id string) templ.Component {
		return antgo.Group(button.New(button.Props{ID: id + "-button"}, antgo.Text("Button")), input.New(input.Props{ID: id + "-input", DefaultValue: option.Some("Input")}), checkbox.New(checkbox.Props{ID: id + "-checkbox"}, antgo.Text("Checkbox")))
	}
	var examples []templ.Component
	for _, item := range []struct{ id, prefix, title string }{
		{"grid-reset-default", "ant-row", "默认 Row"},
		{"grid-reset-custom", "probe-row", "自定义前缀 Row"},
		{"grid-reset-col", "probe-col", "自定义前缀 Col"},
	} {
		children := []templ.Component{gridResetContent(item.id, item.prefix)}
		var node templ.Component
		if item.prefix == "probe-col" {
			node = grid.Col(grid.ColProps{ID: item.id, PrefixCls: item.prefix}, children...)
		} else {
			control := controls(item.id)
			if !audit {
				control = gridResetControls(control)
			}
			children = append(children, control)
			node = grid.Row(grid.RowProps{ID: item.id, PrefixCls: item.prefix}, children...)
		}
		if !audit {
			node = gridResetExample(item.title, node)
		}
		examples = append(examples, node)
	}
	return gridStack(examples...)
}
func GridPortalRegion(mode, cell string) templ.Component {
	p := grid.ColProps{ID: "grid-portal-col-" + cell, Key: key.String("grid-portal-col-" + cell), Span: 12}
	if mode == "changed" {
		p.Span = 6
	}
	if mode == "bad" {
		p.Style = semantic.Style{"padding": "1px;display:none"}
	}
	return grid.Col(p, input.New(input.Props{ID: "grid-portal-draft-" + cell, Key: key.String("grid-portal-draft-" + cell), DefaultValue: option.Some("portal draft")}))
}
func gridPortalStyles(updateA, updateNone event.Binding[input.Change]) templ.Component {
	popup := func(cell string) templ.Component {
		update := updateA
		if cell == "none" {
			update = updateNone
		}
		return popover.New(popover.Props{ID: "grid-portal-" + cell, Trigger: []string{"click"}, PopupContainer: "grid-portal-host", RenderTrigger: element.HTML("button"), TriggerAttrs: templ.Attributes{"type": "button"}, Title: content.Text("逻辑 Row 上下文"), Content: content.View(antgo.Group(input.New(input.Props{ID: "grid-portal-editor-" + cell, DefaultValue: option.Some("initial"), OnChange: update, Attrs: templ.Attributes{"aria-label": "portal mode " + cell}}), antgo.Region("grid-portal-region-"+cell, GridPortalRegion("initial", cell))))}, antgo.Text("打开 "+cell))
	}
	return gridStack(grid.Row(grid.RowProps{ID: "grid-portal-row-a", Gutter: 16}, popup("a")), popup("none"), grid.Row(grid.RowProps{ID: "grid-portal-row-b", Gutter: 40}, element.HTML("div")(templ.Attributes{"id": "grid-portal-host", "class": "grid-portal-host"}, templ.NopComponent)))
}
func gridEqualQueries() templ.Component {
	return config.Provider(config.Props{ID: "grid-equal-scope", Theme: &theme.Config{Token: theme.Token{"screenSMMin": 575, "screenSM": 575, "screenSMMax": 575, "screenMDMin": 575, "screenMD": 575}}}, gridSurface(grid.Row(grid.RowProps{ID: "grid-equal-row", Gutter: grid.Responsive[any]{grid.XS: 8, grid.SM: 24}}, gridCell("grid-equal-col", "相等断点与 XS 同时匹配", grid.ColProps{PrefixCls: "equal-col", Span: 12}))))
}
func gridTheme(algorithm theme.Algorithm) theme.Config {
	return theme.Config{Algorithm: []theme.Algorithm{algorithm}, CSSVar: &theme.CSSVar{Prefix: option.Some("GridBrand"), Key: "grid-brand"}}
}
func Grids(update, remount, portalA, portalNone, gap event.Binding[input.Change], changed event.Binding[grid.Screens]) []Scenario {
	screens := state.New("grid-screens", grid.Screens{grid.XS: false, grid.SM: false, grid.MD: false, grid.LG: false, grid.XL: false, grid.XXL: false, grid.XXXL: false})
	marks := []templ.Component{grid.Observe(grid.ObserveProps{ID: "grid-observer", Bind: state.Bind(screens), OnChange: changed})}
	for _, point := range []grid.Breakpoint{grid.XS, grid.SM, grid.MD, grid.LG, grid.XL, grid.XXL, grid.XXXL} {
		marks = append(marks, checkbox.New(checkbox.Props{ID: "grid-screen-" + string(point), Bind: state.Field[bool](screens, state.Path(string(point))), Disabled: option.Some(true)}, antgo.Text(string(point))))
	}
	marks = append(marks, input.New(input.Props{ID: "grid-screen-reply", Bind: state.Bind(state.New(GridReplyModel, "等待断点通知")), ReadOnly: true, Attrs: templ.Attributes{"aria-label": "服务端断点回调"}}))
	custom := &theme.Config{Token: theme.Token{"screenXSMax": 499, "screenSMMin": 500, "screenSM": 600}}
	return []Scenario{
		{ID: "grid-basic-demo", Title: "24 等分与间距", Description: "Col 按 24 等分布局。Gutter 的二元值分别设置水平与垂直间距，Row 用负 margin 补齐列的内边距。", Wide: true, Content: gridStack(gridSurface(grid.Row(grid.RowProps{ID: "grid-basic-row", Gutter: [2]any{16, 12}}, gridCell("grid-basic-a", "8 / 24", grid.ColProps{Span: 8}), gridCell("grid-basic-b", "8 / 24", grid.ColProps{Span: 8}), gridCell("grid-basic-c", "8 / 24", grid.ColProps{Span: 8}), gridCell("grid-basic-d", "12 / 24", grid.ColProps{Span: 12}), gridCell("grid-basic-e", "12 / 24", grid.ColProps{Span: 12}))))},
		{ID: "grid-responsive-demo", Title: "七档响应式", Description: "XS 列规则无条件生效，SM 至 XXXL 使用各档最小宽度。响应式 gutter 与对齐根据当前匹配的最高已声明断点选取。", Wide: true, Content: gridSurface(grid.Row(grid.RowProps{ID: "grid-responsive-row", Class: "grid-caller", Gutter: [2]any{grid.Responsive[any]{grid.XS: 8, grid.MD: 24, grid.XXXL: 48}, 16}, Align: grid.Responsive[string]{grid.XS: "top", grid.MD: "bottom"}, Justify: grid.Responsive[string]{grid.XS: "start", grid.MD: "center"}}, gridCell("grid-responsive-a", "XS 24 · MD 12 · LG 8", grid.ColProps{XS: 24, SM: 18, MD: 12, LG: 8, XL: 6, XXL: 4, XXXL: 3}), gridCell("grid-responsive-b", "响应式列", grid.ColProps{XS: 24, SM: 6, MD: 12, LG: 16, XL: 18, XXL: 20, XXXL: 21})))},
		{ID: "grid-order-demo", Title: "偏移与排序", Description: "Offset 改逻辑起始 margin，Order 改弹性顺序，Push/Pull 改相对位置；响应式对象可用 0 明确复位。", Wide: true, Content: gridSurface(grid.Row(grid.RowProps{ID: "grid-order-row", Gutter: 16}, gridCell("grid-order-a", "Order 2", grid.ColProps{Span: 6, Order: 2}), gridCell("grid-order-b", "Order 1 · Offset 2", grid.ColProps{Span: 6, Order: 1, Offset: 2}), gridCell("grid-order-c", "Push 2 / MD 0", grid.ColProps{Span: 6, Push: 2, MD: grid.ColSize{Push: 0}})))},
		{ID: "grid-flex-demo", Title: "弹性宽度与不换行", Description: "Flex 接受数字、auto、长度或原生 flex 字符串。Wrap=false 且设置基础 Flex 时补 min-width:0；普通 Style 可覆盖计算值。", Wide: true, Content: gridSurface(grid.Row(grid.RowProps{ID: "grid-flex-row", Wrap: option.Some(false), Gutter: "1rem"}, gridCell("grid-flex-fixed", "120 px", grid.ColProps{Flex: "120px"}), gridCell("grid-flex-auto", "Flex auto", grid.ColProps{Flex: "auto"}), gridCell("grid-flex-two", "Flex 2", grid.ColProps{Flex: 2})))},
		{ID: "grid-style-demo", Title: "普通样式与变量", Description: "Style 最后覆盖计算样式。响应式 flex 变量再覆盖同名自定义变量；基础 Flex 的声明优先于响应式 class。", Wide: true, Content: gridStack(gridSurface(grid.Row(grid.RowProps{ID: "grid-style-row", Gutter: 16, Wrap: option.Some(false), Style: semantic.Style{"margin": "3px", "margin-inline": "7px"}}, gridCell("grid-style-col", "计算 → Style → 响应式变量", grid.ColProps{Flex: 1, SM: grid.ColSize{Flex: 2}, Style: semantic.Style{"padding": "3px", "padding-inline-start": "9px", "--ant-col-sm-flex": "9 9 auto"}}))), gridSurface(grid.Row(grid.RowProps{ID: "grid-style-local-row", Style: semantic.Style{"margin": "3px", "margin-inline": "7px", "gap": "3px", "row-gap": "7px"}}, gridCell("grid-style-local-col", "无 gutter · 新属性按字典序追加", grid.ColProps{Span: 12, Style: semantic.Style{"padding": "3px", "padding-inline": "7px"}}))))},
		{ID: "grid-nested-demo", Title: "嵌套与透明上下文", Description: "普通包装不清除 Row 布局。嵌套 Row 创建新的 gutter / wrap 上下文；Grid 与 Compact 的上下文独立传递。", Wide: true, Content: gridSurface(grid.Row(grid.RowProps{ID: "grid-outer-row", Gutter: 24, Wrap: option.Some(false)}, grid.Col(grid.ColProps{ID: "grid-outer-col", Span: 12}, grid.Row(grid.RowProps{ID: "grid-inner-row"}, gridCell("grid-inner-col", "内层无 gutter", grid.ColProps{Span: 24}))), grid.Col(grid.ColProps{ID: "grid-compact-col", Span: 12}, space.Compact(space.CompactProps{ID: "grid-compact", Size: config.Small}, input.New(input.Props{ID: "grid-compact-input", Placeholder: "紧凑输入", Attrs: templ.Attributes{"aria-label": "栅格紧凑输入"}}), button.New(button.Props{}, antgo.Text("确认"))))))},
		{ID: "grid-observer-demo", Title: "断点模型与 Go 回调", Description: "Observe 不输出可见包装，挂载后将七档匹配结果写入模型并调用类型化 Go 端点。SSR 不推测视口。", Wide: true, Content: antgo.Group(marks...)},
		{ID: "grid-global-demo", Title: "全局断点与组件字体", Description: "全局 screenSMMin 控制列媒体，screenSM 控制观察器。这里分别为 500 与 600，XSMax 为 499；550px 时观察器可全部不匹配，SM 列仍生效。", Wide: true, Content: antgo.Group(config.Provider(config.Props{ID: "grid-global-scope", Theme: custom}, gridSurface(grid.Row(grid.RowProps{ID: "grid-global-row", Gutter: grid.Responsive[any]{grid.XS: 8, grid.SM: 24}}, gridCell("grid-global-col", "SMMin 500 / SM 600", grid.ColProps{PrefixCls: "global-col", XS: 6, SM: 12})))), gridEqualQueries())},
		{ID: "grid-host-demo", Title: "字体与 RTL 宿主", Description: "Row / Col 重置字体与字号，继承宿主颜色及行高。Grid 字号可单独覆盖；RTL 类本身不设置 DOM 方向，dir 属性由宿主决定。", Wide: true, Content: gridStack(gridTypography(), gridDirection())},
		{ID: "grid-region-demo", Title: "区域更新与当前 gutter", Description: "输入 span、nested、observer 或默认值替换两处 Col；bad 演示错误保留原树。服务端恢复每个目标当前的 Row 和 Compact 上下文。", Wide: true, Content: gridStack(input.New(input.Props{ID: "grid-region-editor", DefaultValue: option.Some("flex"), OnChange: update, Attrs: templ.Attributes{"aria-label": "栅格区域内容"}}), gridSurface(grid.Row(grid.RowProps{ID: "grid-live-row", Gutter: grid.Responsive[any]{grid.XS: 8, grid.MD: 40}, Wrap: option.Some(false)}, antgo.Region("grid-region-first", GridRegion("flex", "first")))), gridSurface(grid.Row(grid.RowProps{ID: "grid-other-row", Gutter: 12}, antgo.Region("grid-region-last", GridRegion("flex", "last")))))},
		{ID: "grid-theme-demo", Title: "动态主题与缓存边界", Description: "可切换主题或断点：现有观察器保留挂载时的媒体查询；输入任意文字重挂 Row 后读取新断点。列的数值媒体在同一前缀的页面样式缓存中保持首次配置。", Wide: true, Content: config.Provider(config.Props{ID: "grid-dynamic-scope", Theme: func() *theme.Config { v := gridTheme(theme.DefaultAlgorithm); return &v }()}, themePanel("grid-theme-panel", "Grid · 响应式布局", themeButton("grid-theme-default", "默认", config.SetTheme("grid-dynamic-scope", gridTheme(theme.DefaultAlgorithm))), themeButton("grid-theme-dark", "暗色", config.SetTheme("grid-dynamic-scope", gridTheme(theme.DarkAlgorithm))), themeButton("grid-theme-compact", "紧凑", config.SetTheme("grid-dynamic-scope", gridTheme(theme.CompactAlgorithm))), themeButton("grid-theme-breakpoint", "SM 600", config.SetTheme("grid-dynamic-scope", theme.Config{Token: custom.Token, CSSVar: &theme.CSSVar{Key: "grid-new-key"}})), themeButton("grid-theme-font", "字号 19", config.SetToken(config.TokenTarget{Scope: "grid-dynamic-scope", Component: "Grid", Name: "fontSize"}, 19)), input.New(input.Props{ID: "grid-cache-editor", DefaultValue: option.Some("mounted"), OnChange: remount, Attrs: templ.Attributes{"aria-label": "重挂响应式布局"}}), antgo.Region("grid-cache-region", GridCache("initial"))))},
		{ID: "grid-ordered-demo", Title: "清除计算样式", Description: "普通 Style 清除单侧 longhand 时，其余 gutter 和 flex 声明仍保留。", Wide: true, Content: gridOrderedStyles()},
		{ID: "grid-gap-demo", Title: "有状态样式合并", Description: "在 number / string 间切换相同的 12px 声明，保留原生数值与字符串的更新语义。", Wide: true, Content: gridGapStyles(gap)},
		{ID: "grid-reset-demo", Title: "普通内容与组件重置", Description: "默认与自定义前缀下，普通内容和嵌套组件保持各自的盒模型。", Wide: true, Content: gridResetShowcase(gridResetStyles(false))},
		{ID: "grid-portal-demo", Title: "Portal 中的 Row 上下文", Description: "弹层挂入另一个 Row 时，列与区域仍沿逻辑父级读取 gutter；输入 changed 或 bad 验证更新和失败恢复。", Wide: true, Content: gridPortalStyles(portalA, portalNone)},
		{ID: "grid-audit-demo", Title: "固定上游样式向量", Description: "矩阵对照固定 Ant Design 6.6.7 的浏览器实测，涵盖列级联、flex、gutter 与样式优先级。", Wide: true, Content: gridAudit(gridAuditCases())},
	}
}
