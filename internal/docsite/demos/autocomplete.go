package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/autocomplete"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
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

const AutoCompleteExample = `query := state.New("query", "")
autocomplete.New(autocomplete.Props[string]{
    Ref: autocomplete.NewRef("query-input"),
    Bind: state.Bind(query),
    Placeholder: "输入任意文字或选择建议",
    Options: []autocomplete.Option{
        {Value: "Button", Label: content.Text("Button 按钮")},
        {Value: "Select", Label: content.Text("Select 选择器")},
    },
})`

func autocompleteNormalOptions() []autocomplete.Option {
	return []autocomplete.Option{
		{Value: "Button", Label: content.Text("Button 按钮")},
		{Value: "Input", Label: content.Text("Input 输入框")},
		{Value: "Select", Label: content.Text("Select 选择器")},
		{Value: "Form", Label: content.Text("Form 表单")},
	}
}

func autocompleteNormalColumn(children ...templ.Component) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "12px", "width": "100%", "min-width": "0"}}, children...)
}

func autocompleteNormalLabel(label string, child templ.Component) templ.Component {
	return autocompleteNormalColumn(element.New("span", element.Props{}, antgo.Text(label)), child)
}

func autocompleteNormalProps(id, placeholder string) autocomplete.Props[string] {
	return autocomplete.Props[string]{Ref: autocomplete.NewRef("autocomplete-normal-" + id), Options: autocompleteNormalOptions(), Placeholder: placeholder, Style: semantic.Style{"width": "320px", "max-width": "100%"}}
}

type autocompleteNormalFormValues struct {
	Query string `json:"query"`
}

func AutoCompleteScenarios(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	query := state.New("autocomplete-normal-query", "")
	callback := state.New("autocomplete-normal-callback", "输入文字或选择一项")
	basic := autocompleteNormalProps("basic", "输入任意文字或选择建议")
	basic.Bind = state.Bind(query)
	basic.OnSearch = event.Do[autocomplete.SearchChange](state.Set(callback, "最近触发：输入搜索"))
	basic.OnSelect = event.Do[autocomplete.Selection](state.Set(callback, "最近触发：选择建议"))
	basicContent := autocompleteNormalColumn(
		autocomplete.New(basic),
		input.New(input.Props{ID: "autocomplete-normal-value", Bind: state.Bind(query), ReadOnly: true, Prefix: content.Text("当前值"), Style: semantic.Style{"width": "320px", "max-width": "100%"}, Attrs: templ.Attributes{"aria-label": "自动完成当前模型值"}}),
		input.New(input.Props{ID: "autocomplete-normal-callback", Bind: state.Bind(callback), ReadOnly: true, Variant: config.Borderless, Style: semantic.Style{"width": "320px", "max-width": "100%"}, Attrs: templ.Attributes{"aria-label": "最近一次自动完成回调"}}),
	)

	unfiltered := autocompleteNormalProps("unfiltered", "默认保留全部建议")
	filtered := autocompleteNormalProps("filtered", "输入 input、form 或中文标签")
	filtered.Options = []autocomplete.Option{
		{Label: content.Text("基础输入"), Options: []autocomplete.Option{
			{Value: "Input", Label: content.Text("Input 输入框")},
			{Value: "AutoComplete", Label: content.Text("AutoComplete 自动完成")},
			{Value: "Disabled", Label: content.Text("Disabled 禁用建议"), Disabled: true},
		}},
		{Value: "Form", Label: content.Text("Form 表单")},
	}
	optionLabel := expr.Get(expr.Get(expr.Value(), expr.Literal("option")), expr.Literal("label"))
	searchText := expr.Get(expr.Value(), expr.Literal("inputValue"))
	filtered.ShowSearch = autocomplete.SearchConfig{FilterOption: expr.Call("includes", expr.Lower(expr.String(optionLabel)), expr.Lower(searchText))}
	filtered.NotFoundContent = content.Text("没有匹配建议，仍可保留自由输入")

	backfill := autocompleteNormalProps("backfill", "方向键浏览时回填候选值")
	backfill.Backfill = true
	noBackfill := autocompleteNormalProps("no-backfill", "方向键只高亮，回车确认")
	keyboardContent := autocompleteNormalColumn(
		autocompleteNormalLabel("启用 backfill", autocomplete.New(backfill)),
		autocompleteNormalLabel("关闭 backfill", autocomplete.New(noBackfill)),
		element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}},
			button.New(button.Props{ID: "autocomplete-normal-focus", OnClick: event.Do[button.Click](backfill.Ref.Focus())}, antgo.Text("聚焦回填输入框")),
			button.New(button.Props{ID: "autocomplete-normal-blur", OnClick: event.Do[button.Click](backfill.Ref.Blur())}, antgo.Text("移开焦点")),
		),
	)

	customStatus := state.New("autocomplete-normal-custom-status", "尚未输入")
	custom := autocompleteNormalProps("custom-input", "")
	area := autocompleteNormalProps("custom-area", "")
	customContent := autocompleteNormalColumn(
		autocompleteNormalLabel("真实 Input", autocomplete.New(custom, input.New(input.Props{Prefix: content.Text("关键词"), Placeholder: "自定义 Input 的占位提示", OnChange: event.Do[input.Change](state.Set(customStatus, "Input 的原始 OnChange 已触发")), Attrs: templ.Attributes{"aria-label": "自定义自动完成 Input"}}))),
		autocompleteNormalLabel("真实 TextArea", autocomplete.New(area, input.TextArea(input.TextAreaProps{Placeholder: "输入多行内容或选择建议", AutoSize: input.AutoSizeOptions{MinRows: option.Some(2.0), MaxRows: option.Some(4.0)}, OnChange: event.Do[input.Change](state.Set(customStatus, "TextArea 的原始 OnChange 已触发")), Attrs: templ.Attributes{"aria-label": "自定义自动完成 TextArea"}}))),
		input.New(input.Props{ID: "autocomplete-normal-custom-status", Bind: state.Bind(customStatus), ReadOnly: true, Variant: config.Borderless, Style: semantic.Style{"width": "320px", "max-width": "100%"}, Attrs: templ.Attributes{"aria-label": "自定义输入原始回调"}}),
	)

	providerDefault := autocompleteNormalProps("provider-default", "Provider 开启 clear，这里仍默认关闭")
	providerDefault.DefaultValue = option.Some("Input")
	providerClear := autocomplete.Props[*string]{Ref: autocomplete.NewRef("autocomplete-normal-provider-clear"), Options: autocompleteNormalOptions(), DefaultValue: option.Some(autocompleteNormalString("Button")), AllowClear: true, Placeholder: "显式开启 clear", Style: semantic.Style{"width": "320px", "max-width": "100%"}}
	semanticNames := semantic.ClassNames{}
	for _, part := range []string{"root", "prefix", "input", "placeholder", "content", "clear", "popup.root", "popup.list", "popup.listItem"} {
		semanticNames[part] = "autocomplete-demo-" + strings.ReplaceAll(part, ".", "-")
	}
	variants := []templ.Component{autocompleteNormalLabel("Provider clear 隔离", autocomplete.New(providerDefault)), autocompleteNormalLabel("显式开启清空", autocomplete.New(providerClear))}
	for index, variant := range []config.Variant{config.Outlined, config.Filled, config.Borderless, config.Underlined} {
		p := autocompleteNormalProps("variant-"+string(variant), string(variant))
		p.Variant, p.ClassNames = variant, semanticNames
		p.Prefix, p.DefaultValue = content.Text("查"), option.Some("Input")
		if index == 0 {
			p.Size = config.Small
		}
		if index == 1 {
			p.Size, p.Status = config.Large, "warning"
		}
		if index == 3 {
			p.Status = "error"
		}
		p.Styles = semantic.Styles{"input": {"letter-spacing": "0.3px"}, "popup.listItem": {"font-weight": "500"}}
		p.PrepareContent, p.Virtual = true, option.Some(false)
		p.Options[0].Label = content.View(element.New("strong", element.Props{}, antgo.Text("Button 按钮 · Go 标签")))
		variants = append(variants, autocompleteNormalLabel(string(variant), autocomplete.New(p)))
	}
	providerContent := config.Provider(config.Props{ID: "autocomplete-normal-provider", Direction: config.RTL, Select: &config.SelectConfig{AllowClear: true}}, autocompleteNormalColumn(variants...))

	ref := form.NewRef("autocomplete-normal-form", option.Some(autocompleteNormalFormValues{Query: ""}))
	finish, err := event.NewEndpoint[form.Submit[autocompleteNormalFormValues]]("/actions/autocomplete/normal/form-finish", func(_ context.Context, data form.Submit[autocompleteNormalFormValues]) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("autocomplete-normal-form-result", element.New("output", element.Props{ID: "autocomplete-normal-form-output", Attrs: templ.Attributes{"aria-live": "polite"}}, antgo.Text("已提交："+data.Values.Query)))}}, nil
	}, event.WithRegions("autocomplete-normal-form-result"))
	if err != nil {
		return nil, err
	}
	mux.Handle(finish.Path(), app.EventHandler(finish))
	field := autocompleteNormalProps("form-field", "输入后提交，前后空格会被去除")
	formContent := form.New(form.Props[autocompleteNormalFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding()},
		form.Item(form.ItemProps{Name: form.Path("query"), Label: "组件关键词", NormalizeExpr: expr.Trim(expr.Value()), Rules: []form.Rule{form.Required("请输入关键词")}}, autocomplete.New(field)),
		element.New("div", element.Props{Style: semantic.Style{"display": "flex", "gap": "8px", "flex-wrap": "wrap"}}, button.New(button.Props{ID: "autocomplete-normal-form-submit", Type: button.Primary, HTMLType: button.Submit}, antgo.Text("提交表单")), button.New(button.Props{ID: "autocomplete-normal-form-reset", HTMLType: button.Reset}, antgo.Text("重置"))),
	)

	remoteValue := state.New("autocomplete-normal-remote-value", "")
	var suggestions event.Binding[autocomplete.SearchChange]
	remoteBody := func(query string) templ.Component {
		p := autocompleteNormalProps("remote", "输入关键词，向本地服务请求建议")
		p.Key, p.Bind, p.OnSearch = key.String("autocomplete-normal-remote"), state.Bind(remoteValue), suggestions
		if query != "" {
			p.Options = []autocomplete.Option{{Value: query + " 文档", Label: content.Text(query + " 文档")}, {Value: query + " 示例", Label: content.Text(query + " 示例")}, {Value: query + " API", Label: content.Text(query + " API")}}
		}
		return autocompleteNormalColumn(autocomplete.New(p), element.New("span", element.Props{ID: "autocomplete-normal-remote-query", Attrs: templ.Attributes{"aria-live": "polite"}}, antgo.Text(fmt.Sprintf("服务端最近处理：%q", query))))
	}
	remote, err := event.NewEndpoint[autocomplete.SearchChange]("/actions/autocomplete/normal/suggestions", func(_ context.Context, data autocomplete.SearchChange) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("autocomplete-normal-remote-region", remoteBody(data.Search))}}, nil
	}, event.WithKind(event.Query), event.WithRegions("autocomplete-normal-remote-region"))
	if err != nil {
		return nil, err
	}
	suggestions = remote.Binding()
	mux.Handle(remote.Path(), app.EventHandler(remote))
	formAndRemote := autocompleteNormalColumn(formContent, antgo.Region("autocomplete-normal-form-result", element.New("output", element.Props{ID: "autocomplete-normal-form-output"}, antgo.Text("尚未提交"))), autocompleteNormalLabel("HTTP 建议与稳定 Region", antgo.Region("autocomplete-normal-remote-region", remoteBody(""))))

	picked := state.New("autocomplete-choice", "")
	wrapped := autocompleteNormalProps("popup", "输入组件名")
	wrapped.Bind = state.Bind(picked)
	wrapped.PopupContainer = "autocomplete-local-host"
	wrapped.PopupRender = func(_ context.Context, info autocomplete.PopupRenderInfo) (templ.Component, error) {
		return element.New("div", element.Props{ID: "autocomplete-menu-wrapper"},
			element.New("div", element.Props{Style: semantic.Style{"padding": "4px 12px", "font-weight": "600"}}, antgo.Text("候选组件")),
			info.Origin,
			button.New(button.Props{ID: "autocomplete-quick", Type: button.Link, OnClick: event.Do[button.Click](state.Set(picked, "Table"))}, antgo.Text("使用 Table")),
		), nil
	}
	replaced := autocompleteNormalProps("replacement", "自定义候选内容")
	replaced.PopupRender = func(context.Context, autocomplete.PopupRenderInfo) (templ.Component, error) {
		return element.New("div", element.Props{ID: "autocomplete-empty-popup", Style: semantic.Style{"padding": "8px 12px"}}, antgo.Text("暂无可选组件")), nil
	}
	popupContent := element.New("div", element.Props{ID: "autocomplete-local-host", Style: semantic.Style{"position": "relative", "width": "100%"}},
		autocompleteNormalColumn(autocompleteNormalLabel("附加操作", autocomplete.New(wrapped)), autocompleteNormalLabel("替换菜单", autocomplete.New(replaced))))

	popupContent = config.Provider(config.Props{ID: "suggestions-config", PopupOverflow: "scroll"}, popupContent)
	return []Scenario{
		{ID: "autocomplete-popup", Title: "自定义候选浮层", Description: "输入组件名。第一个浮层在原列表下方增加快捷操作，第二个浮层展示自定义内容。", Content: popupContent},
		{ID: "autocomplete-basic", Title: "自由输入与模型", Description: "建议列表不限制输入值。选择建议会更新同一个模型，输入搜索和选择建议分别显示对应回调。", Content: basicContent},
		{ID: "autocomplete-search", Title: "搜索建议与分组", Description: "默认展示全部建议；第二个输入框通过表达式按标签过滤，不区分英文大小写。禁用项不可选择，没有匹配项时仍能输入。", Content: autocompleteNormalColumn(autocompleteNormalLabel("默认不过滤", autocomplete.New(unfiltered)), autocompleteNormalLabel("显式过滤", autocomplete.New(filtered)))},
		{ID: "autocomplete-keyboard", Title: "键盘与回填", Description: "输入后按方向键浏览建议，再按回车确认或 Escape 关闭。启用 backfill 时键盘高亮会临时回填，鼠标悬停只改变高亮。", Content: keyboardContent},
		{ID: "autocomplete-custom-input", Title: "自定义真实输入", Description: "传入一个真实 Input 或 TextArea，保留它自己的前缀、占位提示和 OnChange；AutoComplete 共用该输入，不增加镜像输入。", Content: customContent},
		{ID: "autocomplete-provider", Title: "清空、变体与 RTL", Description: "AutoComplete 默认关闭清空按钮，显式 AllowClear 才开启。下面使用 Select 的局部配置、RTL、四种变体、尺寸、状态、九个语义部位和 Go 建议标签。", Content: providerContent},
		{ID: "autocomplete-form-remote", Title: "表单与服务端建议", Description: "表单在同一个字段模型中归一化、校验、提交和重置。下面的建议通过显式 HTTP 端点更新稳定 Region，输入值和焦点由现有运行时保存。", Content: formAndRemote},
	}, nil
}

func autocompleteNormalString(value string) *string { return &value }
