package demos

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/dropdown"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

const DropdownExample = `dropdown.New(dropdown.Props{
    Trigger: []dropdown.Trigger{dropdown.Click},
    Arrow: option.Some(true),
    RenderTrigger: dropdown.ButtonTrigger(button.Props{}),
    Child: content.Text("操作菜单"),
    Menu: &menu.Props{Items: []menu.Item{
        {Key: key.String("edit"), Label: content.Text("编辑")},
        {Key: key.String("copy"), Label: content.Text("复制")},
    }},
})`

func dropdownNormalMenu() *menu.Props {
	return &menu.Props{Items: []menu.Item{
		{Key: key.String("edit"), Label: content.Text("编辑")},
		{Key: key.String("copy"), Label: content.Text("复制")},
		{Key: key.String("more"), Label: content.Text("更多操作"), Children: []menu.Item{
			{Key: key.String("archive"), Label: content.Text("归档")},
			{Key: key.String("delete"), Label: content.Text("删除"), Danger: true},
		}},
		{Key: key.String("disabled"), Label: content.Text("暂不可用"), Disabled: true},
	}}
}

func DropdownScenarios() []Scenario {
	return []Scenario{
		{ID: "dropdown-basic", Title: "点击菜单", Description: "点击按钮展开，支持子菜单、禁用项和箭头定位。", Content: dropdown.New(dropdown.Props{ID: "dropdown-normal-basic", Child: content.Text("操作菜单"), RenderTrigger: dropdown.ButtonTrigger(button.Props{}), Trigger: []dropdown.Trigger{dropdown.Click}, Arrow: option.Some(true), Menu: dropdownNormalMenu()})},
		{ID: "dropdown-hover", Title: "悬停展开", Description: "将鼠标移到文字上展开菜单，也可以使用键盘聚焦后按方向键。", Content: dropdown.New(dropdown.Props{ID: "dropdown-normal-hover", Child: content.View(antgo.Group(antgo.Text("悬停查看操作 "), icons.DownOutlined())), TriggerAttrs: map[string]any{"tabindex": "0"}, Menu: dropdownNormalMenu()})},
		{ID: "dropdown-context", Title: "右键菜单", Description: "在文字区域点击鼠标右键，菜单跟随实际指针位置。", Wide: true, Content: element.New("div", element.Props{Style: semantic.Style{"width": "100%", "padding": "28px", "border": "1px dashed var(--ant-color-border)", "border-radius": "6px"}}, dropdown.New(dropdown.Props{ID: "dropdown-normal-context", RenderTrigger: element.HTML("div"), Child: content.Text("在这里点击鼠标右键"), Trigger: []dropdown.Trigger{dropdown.ContextMenu}, Menu: dropdownNormalMenu()}))},
		{ID: "dropdown-custom", Title: "自定义浮层", Description: "菜单与真实 Go 输入框组合；关闭后再次展开保留同一个输入框和草稿。", Content: dropdown.New(dropdown.Props{ID: "dropdown-normal-custom", Child: content.Text("菜单与输入框"), RenderTrigger: dropdown.ButtonTrigger(button.Props{}), Trigger: []dropdown.Trigger{dropdown.Click}, Menu: dropdownNormalMenu(), PopupRender: func(origin content.Node) content.Node {
			return content.View(element.New("div", element.Props{Style: semantic.Style{"background": "var(--ant-color-bg-elevated)", "border-radius": "8px", "box-shadow": "var(--ant-box-shadow-secondary)"}}, origin.Component(), element.New("div", element.Props{Style: semantic.Style{"padding": "8px"}}, input.New(input.Props{ID: "dropdown-normal-input", DefaultValue: option.Some("可编辑的 Go 内容"), Attrs: map[string]any{"aria-label": "菜单备注"}}))))
		}})},
		{ID: "dropdown-button", Title: "复合按钮", Description: "左侧执行主操作，右侧展开更多操作。", Content: dropdown.Button(dropdown.ButtonProps{Props: dropdown.Props{ID: "dropdown-normal-button", Child: content.Text("主操作"), Menu: dropdownNormalMenu()}})},
	}
}
