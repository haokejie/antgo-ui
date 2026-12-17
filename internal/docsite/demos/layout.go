package demos

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/layout"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
)

const LayoutReplyModel = "layout-event-reply"

func layoutFrame(id string, side layout.SiderProps) templ.Component {
	side.ID = id + "-sider"
	return layout.New(layout.Props{ID: id, Style: semantic.Style{"min-height": "220px"}}, layout.Sider(side, layoutLabel("导航 · Navigation")), layout.New(layout.Props{ID: id + "-main"}, layout.Header(layout.PartProps{ID: id + "-header", Style: semantic.Style{"color": "white"}}, antgo.Text("AntGo / 工作空间")), layout.Content(layout.PartProps{ID: id + "-content", Style: semantic.Style{"padding": "24px"}}, antgo.Text("以语义区域组织页面内容")), layout.Footer(layout.PartProps{ID: id + "-footer"}, antgo.Text("AntGo UI · Layout"))))
}
func LayoutRegion(mode string, collapse event.Binding[layout.Collapse], breakpoint event.Binding[bool]) templ.Component {
	p := layout.SiderProps{ID: "layout-live-sider", Key: key.String("layout-live-sider"), Collapsible: true, CollapsedWidth: 0, Breakpoint: layout.MD, OnCollapse: collapse, OnBreakpoint: breakpoint}
	if mode == "sm" {
		p.Breakpoint = layout.SM
	}
	if mode == "clear" {
		p.Breakpoint = ""
	}
	if mode == "bad" {
		p.Style = semantic.Style{"padding": "1px;display:none"}
	}
	return layout.Sider(p, input.New(input.Props{ID: "layout-live-input", Key: key.String("layout-live-input"), DefaultValue: option.Some("区域草稿"), Attrs: templ.Attributes{"aria-label": "布局区域草稿"}}), antgo.Region("layout-child-region", layoutLabel("Sider 内部区域")))
}
func LayoutPreparedChild(changed event.Binding[input.Change]) templ.Component {
	return input.New(input.Props{ID: "layout-prepared-input", Key: key.String("prepared-input"), DefaultValue: option.Some("首次挂载"), AutoFocus: true, OnChange: changed, Attrs: templ.Attributes{"aria-label": "预备 trigger 输入"}})
}
func LayoutPreparedTrigger(changed event.Binding[input.Change]) templ.Component {
	return space.New(space.Props{ID: "layout-prepared-space", Size: 8}, antgo.Region("layout-prepared-region", LayoutPreparedChild(changed)), grid.Row(grid.RowProps{ID: "layout-prepared-row", Gutter: grid.Responsive[any]{grid.XS: 8, grid.SM: 24}}, grid.Col(grid.ColProps{ID: "layout-prepared-col", PrefixCls: "prepared-col", XS: 6, SM: 12}, antgo.Text("预备 Grid"))))
}
func Layouts(update event.Binding[input.Change], collapse event.Binding[layout.Collapse], breakpoint event.Binding[bool], child event.Binding[input.Change]) []Scenario {
	model := state.New("layout-collapsed", false)
	reply := state.Bind(state.New(LayoutReplyModel, "等待交互"))
	// Standalone examples receive callback results without the separate output field.
	withReply := func(body templ.Component) templ.Component {
		return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			if _, _, err := reply.Resolve(ctx); err != nil {
				return err
			}
			return body.Render(ctx, w)
		})
	}
	opaque := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return layout.Sider(layout.SiderProps{ID: "layout-opaque-sider"}, antgo.Text("挂载时发现")).Render(ctx, w)
	})
	return []Scenario{
		{ID: "layout-basic-demo", Title: "页面区域", Description: "Layout、Header、Sider、Content 和 Footer 组合成页面骨架。侧栏内容始终保留，折叠只改变宽度。", Wide: true, Content: layoutSurface(layoutFrame("layout-basic", layout.SiderProps{Collapsible: true}))},
		{ID: "layout-model-demo", Title: "绑定折叠模型", Description: "Bind 使用 bool 模型；点击触发器更新模型。静态 Collapsed 则只发出提议，等待业务更新受控参数。", Wide: true, Content: withReply(layoutSurface(layoutFrame("layout-model", layout.SiderProps{Bind: state.Bind(model), Collapsible: true, OnCollapse: collapse}), button.New(button.Props{ID: "layout-model-toggle", OnClick: event.Do[button.Click](state.Toggle(model))}, antgo.Text("切换模型"))))},
		{ID: "layout-controlled-demo", Title: "受控与初始值", Description: "Collapsed=false 优先于 DefaultCollapsed=true；重复点击继续上报相同提议。", Wide: true, Content: withReply(layoutSurface(layoutFrame("layout-controlled", layout.SiderProps{Collapsed: option.Some(false), DefaultCollapsed: option.Some(true), Collapsible: true, OnCollapse: collapse})))},
		{ID: "layout-responsive-demo", Title: "固定响应断点", Description: "MD 在 max-width:767.98px 匹配；每次进入或离开先通知断点，再按需提出折叠。它与 Grid 的主题断点独立。", Wide: true, Content: withReply(layoutSurface(layoutFrame("layout-responsive", layout.SiderProps{Breakpoint: layout.MD, CollapsedWidth: 0, OnCollapse: collapse, OnBreakpoint: breakpoint})))},
		{ID: "layout-trigger-demo", Title: "触发器与右侧布局", Description: "Trigger=null 隐藏触发器；ReverseArrow 改变箭头和零宽触发器位置。右侧顺序由布局声明。", Wide: true, Content: layoutSurface(layout.New(layout.Props{ID: "layout-right", Style: semantic.Style{"min-height": "180px"}}, layout.Content(layout.PartProps{Style: semantic.Style{"padding": "24px"}}, antgo.Text("主内容")), layout.Sider(layout.SiderProps{ID: "layout-right-sider", Collapsible: true, ReverseArrow: true, Theme: layout.Light}, layoutLabel("右侧栏"))), layoutFrame("layout-no-trigger", layout.SiderProps{Collapsible: true, Trigger: content.Null()}))},
		{ID: "layout-width-demo", Title: "CSS 宽度与零宽", Description: "宽度接受数字或 CSS 字符串；计算宽度覆盖普通 Style。0%、0em 同样可产生零宽触发器。", Wide: true, Content: layoutSurface(layoutFrame("layout-percent", layout.SiderProps{Width: "25%", CollapsedWidth: "0%", DefaultCollapsed: option.Some(true), Collapsible: true}), layoutFrame("layout-calc", layout.SiderProps{Width: "calc(120px + 2rem)", CollapsedWidth: 60, Collapsible: true}))},
		{ID: "layout-semantic-demo", Title: "Sider 语义样式", Description: "root 与 body 支持静态样式和纯 Go resolver；resolver 按折叠状态分别求值。", Wide: true, Content: layoutSurface(layoutFrame("layout-semantic", layout.SiderProps{Collapsible: true, ResolveSemantic: func(info semantic.Info) semantic.Slots {
			p := info.Props.(layout.SiderProps)
			padding := "16px"
			if p.Collapsed.Or(false) {
				padding = "4px"
			}
			return semantic.Slots{Styles: semantic.Styles{"body": {"padding": padding, "color": "white"}}}
		}}))},
		{ID: "layout-owner-demo", Title: "嵌套所有权与透明内容", Description: "不透明 Go 内容在挂载后登记到最近 Layout。SSR 可用 HasSider 明确声明；嵌套 Layout 自建侧栏注册域。", Wide: true, Content: layoutSurface(layout.New(layout.Props{ID: "layout-opaque", HasSider: option.Some(true)}, opaque, layout.Content(layout.PartProps{}, layoutLabel("明确 SSR 提示"))), layout.New(layout.Props{ID: "layout-nested-outer"}, layoutFrame("layout-nested-inner", layout.SiderProps{})))},
		{ID: "layout-prepared-demo", Title: "显式预备有限 trigger", Description: "PrepareTrigger 在 SSR 执行一次自定义 Go 内容，预声明资源、模型和 ID；内容保持惰性，低于 SM 时才挂载。隐藏后再次显示从初值创建。需要新 Go 内容时使用 HTTP Region。", Wide: true, Content: withReply(layoutSurface(antgo.Region("layout-prepared-parent-region", LayoutPreparedFrame(collapse, breakpoint, child))))},
		{ID: "layout-region-demo", Title: "Region 与展示上下文", Description: "输入 sm、md 或 clear 更新 Sider 的断点。清空断点移除监听并保留当前状态；bad 验证失败时保留旧树。", Wide: true, Content: withReply(layoutSurface(input.New(input.Props{ID: "layout-region-editor", DefaultValue: option.Some("md"), OnChange: update, Attrs: templ.Attributes{"aria-label": "布局区域模式"}}), layout.New(layout.Props{ID: "layout-region-layout", HasSider: option.Some(true)}, antgo.Region("layout-region-target", LayoutRegion("md", collapse, breakpoint)), layout.Content(layout.PartProps{}, grid.Row(grid.RowProps{Gutter: 16}, grid.Col(grid.ColProps{Span: 24}, space.Compact(space.CompactProps{}, input.New(input.Props{ID: "layout-context-input", Attrs: templ.Attributes{"aria-label": "布局组合输入"}}), button.New(button.Props{}, antgo.Text("组合")))))))))},
		{ID: "layout-theme-demo", Title: "动态主题", Description: "Layout 与 Sider 使用 Layout 组件 token，保留独立的浅色/深色侧栏主题。改变主题不会重建固定断点监听。", Wide: true, Content: withReply(config.Provider(config.Props{ID: "layout-theme-scope", Theme: &theme.Config{}}, themePanel("layout-theme-panel", "Layout · 工作空间", themeButton("layout-theme-default", "默认", config.SetTheme("layout-theme-scope", theme.Config{})), themeButton("layout-theme-dark", "暗色", config.SetTheme("layout-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.DarkAlgorithm}})), themeButton("layout-theme-compact", "紧凑", config.SetTheme("layout-theme-scope", theme.Config{Algorithm: []theme.Algorithm{theme.CompactAlgorithm}})), layoutSurface(layoutFrame("layout-theme", layout.SiderProps{Collapsible: true, Theme: layout.Light, Breakpoint: layout.MD, OnBreakpoint: breakpoint})))))},
		{ID: "layout-events-demo", Title: "类型化 Go 回调", Description: "断点回调是 bool，折叠回调包含 collapsed 与 clickTrigger / responsive 原因。", Wide: true, Content: input.New(input.Props{ID: "layout-event-reply", ReadOnly: true, Bind: reply, Attrs: templ.Attributes{"aria-label": "布局回调结果"}})},
	}
}

func LayoutPreparedFrame(collapse event.Binding[layout.Collapse], breakpoint event.Binding[bool], child event.Binding[input.Change]) templ.Component {
	return config.Provider(config.Props{ID: "layout-prepared-theme", Theme: &theme.Config{Token: theme.Token{"screenXSMax": 499, "screenSMMin": 600, "screenSM": 600}}}, button.New(button.Props{ID: "layout-prepared-theme-change", OnClick: event.Do[button.Click](config.SetTheme("layout-prepared-theme", theme.Config{Token: theme.Token{"screenXSMax": 499, "screenSMMin": 500, "screenSM": 500}}))}, antgo.Text("预备 Grid 断点 500")), layoutFrame("layout-prepared", layout.SiderProps{Key: key.String("layout-prepared-sider"), Breakpoint: layout.SM, CollapsedWidth: 0, PrepareTrigger: true, Trigger: content.View(LayoutPreparedTrigger(child)), OnCollapse: collapse, OnBreakpoint: breakpoint}))
}
