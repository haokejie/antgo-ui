package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/drawer"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

const DrawerExample = `opened := state.New("detail-open", false)
antgo.Group(
    button.New(button.Props{
        OnClick: event.Do[button.Click](state.Set(opened, true)),
    }, antgo.Text("查看详情")),
    drawer.New(drawer.Props{
        Title: content.Text("详情"), Bind: state.Bind(opened),
        OnClose: event.Do[drawer.Close](state.Set(opened, false)),
    }, antgo.Text("面板中的 Go 内容")),
)`

func DrawerScenarios() []Scenario {
	makeDrawer := func(id, label string, p drawer.Props, children ...templ.Component) templ.Component {
		opened := state.New(id+"-open", false)
		p.ID, p.Bind = id, state.Bind(opened)
		p.OnClose = event.Do[drawer.Close](state.Set(opened, false))
		return antgo.Group(button.New(button.Props{ID: id + "-open", OnClick: event.Do[button.Click](state.Set(opened, true))}, antgo.Text(label)), drawer.New(p, children...))
	}
	var directions []templ.Component
	for _, item := range []struct {
		placement drawer.Placement
		label     string
	}{{drawer.Right, "右侧"}, {drawer.Left, "左侧"}, {drawer.Top, "顶部"}, {drawer.Bottom, "底部"}} {
		directions = append(directions, makeDrawer("drawer-normal-"+string(item.placement), item.label+"打开", drawer.Props{Placement: item.placement, Title: content.Text(item.label + "抽屉")}, antgo.Text("点击遮罩、关闭按钮或按 Escape 关闭。Tab 键在抽屉中移动焦点。")))
	}
	nested := makeDrawer("drawer-normal-child", "打开第二层", drawer.Props{Title: content.Text("第二层抽屉"), Size: 300}, antgo.Text("关闭后回到上一层；父抽屉随嵌套面板推开。"))
	return []Scenario{
		{ID: "drawer-basic", Title: "四个方向", Description: "抽屉从页面边缘滑出，关闭后恢复触发按钮的焦点。", Content: antgo.Group(directions...)},
		{ID: "drawer-nested", Title: "嵌套抽屉", Description: "第二层打开时推开父面板，Escape 每次只关闭最上层。", Content: makeDrawer("drawer-normal-parent", "打开第一层", drawer.Props{Title: content.Text("第一层抽屉"), Size: 440}, nested)},
		{ID: "drawer-inline", Title: "在容器内展示", Description: "GetContainer=false 在当前位置渲染；RootStyle 为抽屉设置绝对定位。", Content: element.New("div", element.Props{Style: semantic.Style{"position": "relative", "width": "100%", "height": "260px", "overflow": "hidden", "border": "1px solid #f0f0f0", "padding": "16px"}}, makeDrawer("drawer-normal-inline", "容器内打开", drawer.Props{Title: content.Text("容器内的抽屉"), GetContainer: false, Size: 280, RootStyle: semantic.Style{"position": "absolute"}}, antgo.Text("面板和遮罩均位于这个容器中。")))},
		{ID: "drawer-resize", Title: "拖动调整尺寸", Description: "拖动面板边缘调整宽度，MaxSize 限制最大尺寸。", Content: makeDrawer("drawer-normal-resize", "打开可调整面板", drawer.Props{Title: content.Text("可调整尺寸"), Resizable: true, DefaultSize: 320, MaxSize: option.Some(640.0)}, antgo.Text("拖动面板左边缘的手柄调整尺寸。"))},
		{ID: "drawer-content", Title: "Go 内容与页脚", Description: "真实 Go 输入框在关闭和重开后保留同一份草稿。", Content: makeDrawer("drawer-normal-content", "编辑备注", drawer.Props{Title: content.Text("编辑备注"), Extra: content.Text("草稿"), Footer: content.Text("关闭后重开，继续编辑。")}, input.New(input.Props{ID: "drawer-normal-input", DefaultValue: option.Some("可编辑的 Go 内容"), Attrs: templ.Attributes{"aria-label": "抽屉备注"}}))},
		{ID: "drawer-loading", Title: "加载状态", Description: "Loading 使用 Skeleton 展示内容加载状态。", Content: makeDrawer("drawer-normal-loading", "查看加载状态", drawer.Props{Title: content.Text("加载中"), Loading: true}, antgo.Text("加载完成后的内容"))},
	}
}
