package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"

	"github.com/a-h/templ"
)

const TypographyExample = `typography.Title(typography.TitleProps{
    BlockProps: typography.BlockProps{
        Props: typography.Props{Content: content.Text("开始使用 AntGo UI")},
    },
    Level: option.Some(2.0),
})
typography.Paragraph(typography.ParagraphProps{
    Props: typography.Props{Content: content.Text("使用 Go / templ 组织正文。")},
    Copyable: true,
})`

func TypographyScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	wrap := func(children ...templ.Component) templ.Component {
		return element.New("div", element.Props{Style: semantic.Style{"width": "100%", "min-width": "0"}}, children...)
	}
	block := func(id, text string) typography.BlockProps {
		return typography.BlockProps{Props: typography.Props{ID: id, Content: content.Text(text)}}
	}
	titles := make([]templ.Component, 5)
	for i := range titles {
		titles[i] = typography.Title(typography.TitleProps{BlockProps: block(fmt.Sprintf("typography-normal-title-%d", i+1), fmt.Sprintf("第 %d 级标题", i+1)), Level: option.Some(float64(i + 1))})
	}
	types := []typography.Type{"", typography.Secondary, typography.Success, typography.Warning, typography.Danger}
	names := []string{"默认文本", "次要文本", "成功信息", "警告信息", "错误信息"}
	variants := make([]templ.Component, len(types))
	for i, kind := range types {
		p := block(fmt.Sprintf("typography-normal-type-%d", i), names[i])
		p.Type = kind
		variants[i] = element.New("p", element.Props{}, typography.Text(p))
	}
	long := "AntGo UI 使用 Go 与 templ 组织界面内容，组件共享主题、状态与事件。较长的文字可以按容器宽度省略，并通过展开继续阅读。省略计算保留 UTF16 字符语义，也支持中文与 emoji 🧭。"
	cssLine := block("typography-normal-css-line", long)
	cssLine.Ellipsis = true
	cssLine.Style = semantic.Style{"width": "100%"}
	cssRows := block("typography-normal-css-rows", long+long)
	cssRows.Ellipsis = &typography.EllipsisConfig{Rows: option.Some(2.0)}
	measured := block("typography-normal-measured", long+long)
	measured.Ellipsis = &typography.EllipsisConfig{Rows: option.Some(2.0), Expandable: "collapsible", Suffix: option.Some("（节选）"), Tooltip: true}
	var save event.Binding[string]
	edit := func(text string) templ.Component {
		p := block("typography-normal-edit", text)
		p.Key = key.String("typography-normal-edit")
		p.Editable = &typography.EditConfig{OnChange: save}
		return typography.Paragraph(p)
	}
	endpoint, err := event.NewEndpoint("/actions/typography-normal-edit", func(_ context.Context, text string) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("typography-normal-edit-region", edit(text))}}, nil
	}, event.WithRegions("typography-normal-edit-region"))
	if err != nil {
		return nil, err
	}
	save = endpoint.Binding()
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	copy := block("typography-normal-copy", "复制这段 Go / templ 文本")
	copy.Copyable = true
	richCopy := block("typography-rich-copy", "项目编号 AG-2026")
	richCopy.Copyable = typography.CopyConfig{Tooltips: []content.Node{
		content.View(element.HTML("strong")(nil, antgo.Text("复制项目编号"))),
		content.View(element.HTML("em")(nil, antgo.Text("已复制项目编号"))),
	}}
	richCopy.Editable = typography.EditConfig{EnterIcon: content.View(element.HTML("span")(templ.Attributes{"aria-hidden": "true"}, icons.EnterOutlined()))}
	decorations := []typography.BlockProps{
		{Props: typography.Props{Content: content.Text("Strong")}, Strong: true},
		{Props: typography.Props{Content: content.Text("Italic")}, Italic: true},
		{Props: typography.Props{Content: content.Text("Underline")}, Underline: true},
		{Props: typography.Props{Content: content.Text("Delete")}, Delete: true},
		{Props: typography.Props{Content: content.Text("Mark")}, Mark: true},
		{Props: typography.Props{Content: content.Text("Code")}, Code: true},
		{Props: typography.Props{Content: content.Text("Ctrl + Enter")}, Keyboard: true},
	}
	decorated := make([]templ.Component, len(decorations))
	for i, p := range decorations {
		decorated[i] = element.New("p", element.Props{}, typography.Text(p))
	}
	scenarios := []Scenario{
		{ID: "typography-titles", Title: "标题", Description: "使用 Level 声明 h1 至 h5 的标题层级。", Content: wrap(titles...)},
		{ID: "typography-types", Title: "文本类型", Description: "用次要、成功、警告和错误类型表达文字用途。", Content: wrap(variants...)},
		{ID: "typography-decorations", Title: "文字装饰与链接", Description: "保留原生语义标签，并使用 Link 声明地址和打开方式。", Content: wrap(append(decorated, typography.Link(typography.LinkProps{BlockProps: block("typography-normal-link", "查看使用指南"), Href: option.Some("/getting-started")}))...)},
		{ID: "typography-edit-copy", Title: "复制与编辑", Description: "复制操作提供状态提示；编辑使用真实 TextArea。提交通过业务端点更新正文，Escape 取消。", Content: wrap(typography.Paragraph(copy), typography.Paragraph(richCopy), antgo.Region("typography-normal-edit-region", edit("点击编辑图标修改这段正文")))},
		{ID: "typography-css", Title: "CSS 省略", Description: "普通文本使用单行或多行 CSS 省略，宽度随所在容器变化。", Content: wrap(typography.Text(cssLine), typography.Paragraph(cssRows))},
		{ID: "typography-measured", Title: "测量省略与展开", Description: "附加后缀和展开操作时使用真实 DOM 测量；标量文字支持折叠、展开和提示。", Content: wrap(typography.Paragraph(measured))},
		{ID: "typography-go", Title: "Go 内容与 RTL", Description: "普通内容保留真实 Go 子组件；方向从 Provider 继承。", Content: wrap(config.Provider(config.Props{Direction: config.RTL}, typography.Paragraph(typography.ParagraphProps{Props: typography.Props{ID: "typography-normal-go", Content: content.View(input.New(input.Props{ID: "typography-normal-go-input", DefaultValue: option.Some("项目备注"), Attrs: templ.Attributes{"aria-label": "排版内容备注"}}))}})))},
	}
	copyScenarios, err := TypographyCopyScenarios(mux, app)
	if err != nil {
		return nil, err
	}
	return append(scenarios, copyScenarios...), nil
}
