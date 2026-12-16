package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/mentions"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strings"

	"github.com/a-h/templ"
)

const MentionsExample = `message := state.New("message", "")
mentions.New(mentions.Props{
    Ref: mentions.NewRef("message-input"),
    Bind: state.Bind(message),
    Placeholder: "输入 @ 选择成员",
    Options: []mentions.Option{
        {Value: option.Some("alice"), Label: content.Text("Alice · 设计")},
        {Value: option.Some("bob"), Label: content.Text("Bob · 开发")},
    },
})`

func mentionsNormalOptions() []mentions.Option {
	return []mentions.Option{
		{Value: option.Some("alice"), Label: content.Text("Alice · 设计")},
		{Value: option.Some("allen"), Label: content.Text("Allen · 产品")},
		{Value: option.Some("bob"), Label: content.Text("Bob · 开发")},
		{Value: option.Some("carol"), Label: content.Text("Carol · 暂不可选"), Disabled: true},
	}
}

func mentionsNormalColumn(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
}

func mentionsNormalLabel(label string, child templ.Component) templ.Component {
	return mentionsNormalColumn(element.New("span", element.Props{}, antgo.Text(label)), child)
}

func mentionsNormalProps(name, placeholder string) mentions.Props {
	return mentions.Props{Ref: mentions.NewRef("mentions-normal-" + name), Options: mentionsNormalOptions(), Placeholder: placeholder, Rows: option.Some(2), Style: semantic.Style{"width": "360px", "max-width": "100%"}}
}

type mentionsNormalFormValues struct {
	Message string `json:"message"`
}

func MentionsScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	fullWidthRegion := func(id string, child templ.Component) templ.Component {
		return element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, antgo.Region(id, child))
	}
	message := state.New("mentions-normal-message", "")
	basic := mentionsNormalProps("basic", "输入 @，再用方向键或鼠标选择成员")
	basic.Bind, basic.AllowClear = state.Bind(message), true
	basicContent := mentionsNormalColumn(mentions.New(basic), input.TextArea(input.TextAreaProps{ID: "mentions-normal-message-view", Bind: state.Bind(message), ReadOnly: true, Rows: option.Some(2), Variant: config.Borderless, Style: semantic.Style{"width": "360px", "max-width": "100%"}, Attrs: templ.Attributes{"aria-label": "提及输入当前模型值"}}))

	multiple := mentionsNormalProps("multiple-prefix", "输入 @ 选择成员，或输入 # 选择话题")
	multiple.Prefix, multiple.Split = []string{"@", "#"}, option.Some(" / ")
	multiple.Options = append(multiple.Options, mentions.Option{Value: option.Some("release"), Label: content.Text("release · 发布话题")})
	filtered := mentionsNormalProps("filter", "输入 @设计 或 @开发，按标签筛选")
	filtered.FilterOption = expr.Call("includes", expr.Lower(expr.String(expr.Get(expr.Get(expr.Value(), expr.Literal("option")), expr.Literal("label")))), expr.Lower(expr.Get(expr.Value(), expr.Literal("input"))))
	filtered.NotFoundContent = content.Text("没有匹配成员")
	searchContent := mentionsNormalColumn(mentionsNormalLabel("多个前缀与自定义分隔符", mentions.New(multiple)), mentionsNormalLabel("表达式按展示标签过滤", mentions.New(filtered)))

	middle := mentionsNormalProps("middle", "在句子中间插入成员")
	middle.DefaultValue, middle.Placement = option.Some("你好 😀 @al 后文"), "top"
	middleContent := mentionsNormalColumn(mentions.New(middle), button.New(button.Props{ID: "mentions-normal-caret", OnClick: event.Do[button.Click](middle.Ref.Focus(), middle.Ref.SetSelectionRange(9, 9))}, antgo.Text("把光标放到 @al 后")))
	rtl := mentionsNormalProps("rtl", "输入 @ 查看 RTL 光标浮层")
	rtl.Placement = "top"
	caretContent := mentionsNormalColumn(mentionsNormalLabel("句子中间与上方浮层", middleContent), mentionsNormalLabel("局部 RTL", config.Provider(config.Props{Direction: config.RTL}, mentions.New(rtl))))

	remoteValue := state.New("mentions-normal-remote-message", "")
	var search event.Binding[mentions.Search]
	remoteBody := func(query string) templ.Component {
		p := mentionsNormalProps("remote", "输入 @ 与关键词，向本地服务请求建议")
		p.Key, p.Bind, p.OnSearch, p.FilterOption = key.String("mentions-normal-remote"), state.Bind(remoteValue), search, false
		if query != "" {
			p.Options = []mentions.Option{{Value: option.Some(query + "-team"), Label: content.View(element.New("strong", element.Props{}, antgo.Text(query+" · 团队")))}, {Value: option.Some(query + "-owner"), Label: content.View(element.New("span", element.Props{}, antgo.Text(query+" · 负责人")))}}
		}
		return mentionsNormalColumn(mentions.New(p), element.New("span", element.Props{ID: "mentions-normal-remote-query", Attrs: templ.Attributes{"aria-live": "polite"}}, antgo.Text(fmt.Sprintf("服务端最近检索：%q", query))))
	}
	endpoint, err := event.NewEndpoint[mentions.Search]("/actions/mentions/normal/suggestions", func(_ context.Context, data mentions.Search) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("mentions-normal-remote-region", remoteBody(data.Text))}}, nil
	}, event.WithKind(event.Query), event.WithRegions("mentions-normal-remote-region"))
	if err != nil {
		return nil, err
	}
	search = endpoint.Binding()
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	loading := mentionsNormalProps("loading", "输入 @ 观察加载占位")
	loading.Loading = true
	remoteContent := mentionsNormalColumn(fullWidthRegion("mentions-normal-remote-region", remoteBody("")), mentionsNormalLabel("加载状态", mentions.New(loading)))

	variants := []templ.Component{}
	for index, variant := range []config.Variant{config.Outlined, config.Filled, config.Borderless, config.Underlined} {
		p := mentionsNormalProps("variant-"+string(variant), "输入 @，或清空已填写内容")
		p.Variant, p.DefaultValue, p.AllowClear = variant, option.Some("@alice "), true
		if index == 0 {
			p.Size = config.Small
		}
		if index == 1 {
			p.Size, p.Status = config.Large, "warning"
		}
		if index == 3 {
			p.Status = "error"
		}
		variants = append(variants, mentionsNormalLabel(string(variant), mentions.New(p)))
	}
	auto := mentionsNormalProps("autosize", "输入多行内容，最多显示四行")
	auto.AutoSize = mentions.AutoSizeOptions{MinRows: option.Some(2.0), MaxRows: option.Some(4.0)}
	readOnly := mentionsNormalProps("readonly", "")
	readOnly.ReadOnly, readOnly.DefaultValue = true, option.Some("@alice 这是一段只读文本")
	variants = append(variants, mentionsNormalLabel("自动高度", mentions.New(auto)), mentionsNormalLabel("只读", mentions.New(readOnly)))

	ref := form.NewRef("mentions-normal-form", option.Some(mentionsNormalFormValues{Message: ""}))
	finish, err := event.NewEndpoint[form.Submit[mentionsNormalFormValues]]("/actions/mentions/normal/form-finish", func(_ context.Context, data form.Submit[mentionsNormalFormValues]) (event.Result, error) {
		found, err := mentions.GetMentions(data.Values.Message)
		if err != nil {
			return event.Result{}, err
		}
		values := make([]string, len(found))
		for i, item := range found {
			values[i] = item.Prefix + item.Value
		}
		text := fmt.Sprintf("已提交 %d 个提及：%s", len(found), strings.Join(values, "、"))
		return event.Result{Fragments: []event.Fragment{event.Replace("mentions-normal-form-result", element.New("output", element.Props{ID: "mentions-normal-form-output", Attrs: templ.Attributes{"aria-live": "polite"}}, antgo.Text(text)))}}, nil
	}, event.WithRegions("mentions-normal-form-result"))
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))
	field := mentionsNormalProps("form-field", "输入 @ 选择成员，再提交表单")
	field.AllowClear = true
	names := semantic.ClassNames{"root": "mentions-demo-root", "textarea": "mentions-demo-textarea", "popup": "mentions-demo-popup", "suffix": "mentions-demo-suffix"}
	field.ClassNames, field.Styles = names, semantic.Styles{"textarea": {"letter-spacing": "0.2px"}, "popup": {"min-width": "180px"}}
	formBody := func(revision string) templ.Component {
		controls := element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, button.New(button.Props{ID: "mentions-normal-form-submit", Type: button.Primary, HTMLType: button.Submit}, antgo.Text("提交并解析提及")), button.New(button.Props{ID: "mentions-normal-form-reset", HTMLType: button.Reset}, antgo.Text("重置")))
		actualForm := form.New(form.Props[mentionsNormalFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding()}, form.Item(form.ItemProps{Name: form.Path("message"), Label: "通知内容", NormalizeExpr: expr.Trim(expr.Value()), Rules: []form.Rule{form.Required("请输入通知内容")}}, mentions.New(field)), controls)
		return mentionsNormalColumn(element.New("span", element.Props{ID: "mentions-normal-form-revision"}, antgo.Text("表单内容版本："+revision)), element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%", "min-width": "0"}}, actualForm))
	}
	refresh, err := event.NewEndpoint[button.Click]("/actions/mentions/normal/form-refresh", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("mentions-normal-form-region", formBody("1"))}}, nil
	}, event.WithRegions("mentions-normal-form-region"))
	if err != nil {
		return nil, err
	}
	mux.Handle(refresh.Path(), app.EventHandler(refresh))
	formContent := config.Provider(config.Props{ID: "mentions-normal-form-scope", Mentions: &config.MentionsConfig{Config: semantic.Config{Styles: semantic.Styles{"root": {"border-radius": "8px"}}}}}, mentionsNormalColumn(button.New(button.Props{ID: "mentions-normal-form-refresh", OnClick: refresh.Binding()}, antgo.Text("刷新表单内容")), fullWidthRegion("mentions-normal-form-region", formBody("0")), antgo.Region("mentions-normal-form-result", element.New("output", element.Props{ID: "mentions-normal-form-output"}, antgo.Text("尚未提交")))))

	picked := state.New("mentions-choice", "")
	wrapped := mentionsNormalProps("popup", "输入 @ 搜索项目成员")
	wrapped.Bind = state.Bind(picked)
	wrapped.PopupContainer = "mentions-local-host"
	wrapped.PopupRender = func(_ context.Context, info mentions.PopupRenderInfo) (templ.Component, error) {
		return element.New("div", element.Props{ID: "mentions-menu-wrapper"},
			element.New("div", element.Props{Style: semantic.Style{"padding": "4px 12px", "font-weight": "600"}}, antgo.Text("候选成员")),
			info.Origin,
			button.New(button.Props{ID: "mentions-quick", Type: button.Link, OnClick: event.Do[button.Click](state.Set(picked, "@team "))}, antgo.Text("提及整个团队")),
		), nil
	}
	replaced := mentionsNormalProps("replacement", "自定义候选内容")
	replaced.PopupRender = func(context.Context, mentions.PopupRenderInfo) (templ.Component, error) {
		return element.New("div", element.Props{ID: "mentions-empty-popup", Style: semantic.Style{"padding": "8px 12px"}}, antgo.Text("暂无可选成员")), nil
	}
	popupContent := element.New("div", element.Props{ID: "mentions-local-host", Style: semantic.Style{"position": "relative", "width": "100%"}},
		mentionsNormalColumn(mentionsNormalLabel("附加操作", mentions.New(wrapped)), mentionsNormalLabel("替换菜单", mentions.New(replaced))))
	return []Scenario{
		{ID: "mentions-popup", Title: "自定义候选浮层", Description: "输入 @ 搜索项目成员。第一个浮层在原列表下方增加快捷操作，第二个浮层展示自定义内容。", Content: popupContent},
		{ID: "mentions-basic", Title: "基础提及与模型", Description: "输入 @ 开始选择成员，使用方向键和回车，或直接点击候选项。下方只读区域展示同一个模型。", Content: basicContent},
		{ID: "mentions-prefix-filter", Title: "前缀、分隔符与过滤", Description: "第一个输入框接受 @ 和 #，插入后使用自定义分隔符。第二个输入框按标签过滤；默认过滤则按选项 value 搜索。", Content: searchContent},
		{ID: "mentions-caret", Title: "光标中间插入与 RTL", Description: "点击按钮定位到 @al 后，再输入 i 并选择建议，后文会保留。浮层跟随真实光标位置，也支持上方和 RTL 布局。", Content: caretContent},
		{ID: "mentions-remote", Title: "HTTP 建议与 Go 标签", Description: "键入前缀和关键词后，通过显式 HTTP 端点更新同一个 Region；服务端返回真实 Go 标签。下面另示 loading 状态，加载项不可选择。", Content: remoteContent},
		{ID: "mentions-variants", Title: "变体、尺寸与自动高度", Description: "四种变体、局部状态和清空按钮共享真实 textarea。自动高度随多行内容变化，只读示例保留文本且禁止编辑。", Content: mentionsNormalColumn(variants...)},
		{ID: "mentions-form", Title: "表单、解析与局部配置", Description: "Form 在同一个字段中完成归一化、校验、提交和重置；服务端使用 GetMentions 解析提及。刷新同身份 Region 保留草稿，局部配置展示四个语义部位。", Content: formContent},
	}, nil
}
