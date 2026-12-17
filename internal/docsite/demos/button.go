// Package demos is the shared source of runnable documentation and browser test scenarios.
package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/option"
)

type Scenario struct {
	ID, Title, Description string
	Content                templ.Component
	Wide                   bool
	Source                 []SourceFile
}

type SourceFile struct {
	Name, Code string
}

func ButtonFixtures() []Scenario {
	return []Scenario{
		{ID: "button-types", Title: "按钮类型", Description: "主要、默认、虚线、文本与链接按钮。", Content: antgo.Group(
			button.New(button.Props{Type: button.Primary}, antgo.Text("Primary Button")),
			button.New(button.Props{}, antgo.Text("Default Button")),
			button.New(button.Props{Type: button.Dashed}, antgo.Text("Dashed Button")),
			button.New(button.Props{Type: button.Text}, antgo.Text("Text Button")),
			button.New(button.Props{Type: button.Link, Href: "/getting-started"}, antgo.Text("Link Button")),
		)},
		{ID: "button-sizes", Title: "三种尺寸", Description: "默认高度 32px；大号 40px，小号 24px。", Content: antgo.Group(
			button.New(button.Props{Type: button.Primary, Size: button.Large}, antgo.Text("Large")),
			button.New(button.Props{Type: button.Primary}, antgo.Text("Default")),
			button.New(button.Props{Type: button.Primary, Size: button.Small}, antgo.Text("Small")),
			button.New(button.Props{Shape: button.Round}, antgo.Text("Round")),
		)},
		{ID: "button-disabled", Title: "禁用状态", Description: "禁用按钮不提交表单；链接阻止鼠标与键盘激活。", Content: antgo.Group(
			button.New(button.Props{Type: button.Primary, Disabled: option.Some(true)}, antgo.Text("Primary disabled")),
			button.New(button.Props{Disabled: option.Some(true)}, antgo.Text("Default disabled")),
			button.New(button.Props{Type: button.Link, Href: "/getting-started", Disabled: option.Some(true)}, antgo.Text("Disabled link")),
		)},
		{ID: "button-loading", Title: "加载状态", Description: "加载中阻止重复激活；延迟 300ms 后显示 loading。", Content: antgo.Group(
			button.New(button.Props{Type: button.Primary, Loading: button.LoadingConfig{Active: true}}, antgo.Text("Loading")),
			button.New(button.Props{ID: "delayed-button", Loading: button.LoadingConfig{Active: true, Delay: 300}}, antgo.Text("Delayed loading")),
		)},
		{ID: "button-danger", Title: "危险操作与中文间距", Description: "Danger 显示危险语义；两个汉字默认插入视觉间距。", Content: antgo.Group(
			button.New(button.Props{Type: button.Primary, Danger: true}, antgo.Text("删除")),
			button.New(button.Props{Danger: true}, antgo.Text("Danger")),
			button.New(button.Props{Type: button.Primary}, antgo.Text("保存")),
		)},
	}
}
