package demos

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

// SelectPresentation keeps ordinary documentation readable. Edge declarations
// live on the explicit presentation audit page rather than crowding normal demos.
func SelectPresentation(audit bool) []Scenario {
	choices := []selectbox.Option{{Value: "a", Label: content.Text("Alpha extended")}, {Value: "b", Label: content.Text("Beta")}, {Value: "c", Label: content.Text("中文标签")}, {Value: "d", Label: content.Text("Delta")}, {Value: "e", Label: content.Text("Emoji😀Label")}, {Value: "f", Label: content.Text("Foxtrot")}}
	style := semantic.Style{"width": "320px", "max-width": "100%"}
	a := "a"
	basic := func(id string) selectbox.Props[*string] {
		return selectbox.Props[*string]{ID: id, Options: choices, DefaultValue: option.Some(&a), AllowClear: true, Style: style}
	}
	multi := func(id string) selectbox.Props[[]string] {
		return selectbox.Props[[]string]{ID: id, Mode: selectbox.Multiple, Options: choices, DefaultValue: option.Some([]string{"a", "b", "c", "d", "e", "f"}), AllowClear: true, Style: style}
	}
	p := basic("select85-adornments")
	p.Prefix = content.Text("城市")
	p.SuffixIcon = content.View(icons.DownOutlined())
	p.AllowClear = selectbox.ClearOptions{ClearIcon: content.View(icons.CloseCircleFilled()), Label: option.Some("清空城市")}
	if audit {
		// This fixture compares literal text slots with the React reference.
		p.SuffixIcon = content.Text("↓")
		p.AllowClear = selectbox.ClearOptions{ClearIcon: content.Text("×"), Label: option.Some("清空城市")}
	}
	n := multi("select85-numeric")
	n.MaxTagCount = 2
	n.MaxTagTextLength = option.Some(6.0)
	r := multi("select85-responsive")
	r.MaxTagCount = selectbox.Responsive
	loading := basic("select85-loading")
	loading.Loading = true
	styled := basic("select85-styled")
	styled.ShowSearch = option.Some(true)
	styled.PopupMatchSelectWidth = 440
	styled.PopupClassName = "select85-popup"
	styled.PopupStyle = semantic.Style{"background-color": "rgb(250, 252, 255)"}
	if !audit {
		styled.PopupStyle["max-width"] = "calc(100vw - 40px)"
	}
	styled.Options = cloneSelect85Options(choices)
	styled.Options[0].Class = "select85-option"
	styled.Options[0].Style = semantic.Style{"color": "rgb(120, 32, 90)", "font-weight": "600", "visibility": "visible"}
	styled.Styles = semantic.Styles{"popup.listItem": {"color": "rgb(20, 50, 100)"}}
	scenarios := []Scenario{
		{ID: "select-adornments", Title: "前后内容与清空", Description: "前缀、后缀和清空图标使用普通 Go 内容，清空按钮可指定无障碍标签。", Content: selectbox.New(p)},
		{ID: "select-tag-count", Title: "多选标签收纳", Description: "保留两个标签，其余以数量显示；长标签按 UTF-16 长度截断。", Content: selectbox.New(n)},
		{ID: "select-responsive", Title: "响应式标签", Description: "标签随容器宽度收纳。选择结果和键盘操作不受展示数量影响。", Content: selectbox.New(r)},
		{ID: "select-loading", Title: "加载中", Description: "加载图标与自定义后缀采用相同的内容入口。", Content: selectbox.New(loading)},
		{ID: "select-empty", Title: "空结果", Description: "没有可匹配选项时展示标准空状态。", Content: selectbox.New(selectbox.Props[*string]{ID: "select85-empty", ShowSearch: option.Some(true), Placeholder: "搜索选项", Style: style})},
		{ID: "select-styled", Title: "选项与弹层样式", Description: "选项样式也用于单选标签；弹层可单独设置宽度、类名与样式。", Content: selectbox.New(styled)},
	}
	if !audit {
		return scenarios
	}
	singleCase := func(id string, change func(*selectbox.Props[*string])) {
		p := basic("select85-" + id)
		change(&p)
		scenarios = append(scenarios, Scenario{ID: "select-audit-" + id, Title: id, Content: selectbox.New(p)})
	}
	multiCase := func(id string, change func(*selectbox.Props[[]string])) {
		p := multi("select85-" + id)
		change(&p)
		scenarios = append(scenarios, Scenario{ID: "select-audit-" + id, Title: id, Content: selectbox.New(p)})
	}
	field := func(name string) expr.Expression { return expr.Get(expr.Value(), expr.Literal(name)) }
	suffixRules := []selectbox.SuffixCase{
		{When: expr.Boolean(field("loading")), Content: content.Text("WAIT")},
		{When: expr.Call("equal", field("searchValue"), expr.Literal("hide")), Content: content.Null()},
		{When: expr.Boolean(field("searchValue")), Content: content.Number(0)},
		{When: field("open"), Content: content.Text("OPEN")},
		{When: field("focused"), Content: content.Text("FOCUS")},
		{When: field("showSearch"), Content: content.Text("READY")},
	}
	singleCase("suffix-dynamic", func(p *selectbox.Props[*string]) {
		p.ShowSearch = option.Some(true)
		p.SuffixRender = suffixRules
	})
	singleCase("suffix-dynamic-loading", func(p *selectbox.Props[*string]) {
		p.Loading = true
		p.ShowSearch = option.Some(true)
		p.SuffixRender = suffixRules
	})
	dynamic := basic("select85-suffix-provider")
	dynamic.ShowSearch = option.Some(true)
	scenarios = append(scenarios, Scenario{ID: "select-audit-suffix-provider", Title: "suffix-provider", Content: config.Provider(config.Props{Select: &config.SelectConfig{SuffixRender: suffixRules}}, selectbox.New(dynamic))})
	singleCase("suffix-null", func(p *selectbox.Props[*string]) { p.SuffixIcon = content.Null() })
	singleCase("suffix-false", func(p *selectbox.Props[*string]) { p.SuffixIcon = content.Bool(false); p.Loading = true })
	singleCase("suffix-zero", func(p *selectbox.Props[*string]) { p.SuffixIcon = content.Number(0) })
	singleCase("arrow-hidden", func(p *selectbox.Props[*string]) { p.ShowArrow = option.Some(false) })
	singleCase("suffix-null-arrow", func(p *selectbox.Props[*string]) { p.SuffixIcon = content.Null(); p.ShowArrow = option.Some(true) })
	singleCase("loading-custom", func(p *selectbox.Props[*string]) { p.Loading = true; p.LoadingIcon = content.Text("WAIT") })
	singleCase("search-custom", func(p *selectbox.Props[*string]) {
		p.ShowSearch = option.Some(true)
		p.SearchIcon = content.Text("FIND")
	})
	singleCase("clear-object", func(p *selectbox.Props[*string]) { p.AllowClear = selectbox.ClearOptions{} })
	singleCase("clear-zero", func(p *selectbox.Props[*string]) {
		p.AllowClear = selectbox.ClearOptions{ClearIcon: content.Number(0), Label: option.Some("")}
	})
	singleCase("empty-null", func(p *selectbox.Props[*string]) { p.Options = nil; p.NotFoundContent = content.Null() })
	singleCase("empty-zero", func(p *selectbox.Props[*string]) { p.Options = nil; p.NotFoundContent = content.Number(0) })
	singleCase("empty-custom", func(p *selectbox.Props[*string]) {
		p.Options = nil
		p.NotFoundContent = content.View(templ.Raw("<strong>没有匹配项</strong>"))
	})
	singleCase("style-empty", func(p *selectbox.Props[*string]) {
		p.Options = cloneSelect85Options(choices)
		p.Options[0].Style = semantic.Style{}
	})
	singleCase("width-false", func(p *selectbox.Props[*string]) { p.PopupMatchSelectWidth = false })
	singleCase("width-zero", func(p *selectbox.Props[*string]) { p.PopupMatchSelectWidth = 0 })
	singleCase("prefix-zero", func(p *selectbox.Props[*string]) { p.Prefix = content.Number(0) })
	multiCase("tags-zero", func(p *selectbox.Props[[]string]) { p.MaxTagCount = 0 })
	multiCase("tags-negative", func(p *selectbox.Props[[]string]) { p.MaxTagCount = -1; p.MaxTagTextLength = option.Some(-1.0) })
	multiCase("tags-fraction", func(p *selectbox.Props[[]string]) { p.MaxTagCount = 1.5; p.MaxTagPlaceholder = content.Number(0) })
	multiCase("tags-placeholder", func(p *selectbox.Props[[]string]) {
		p.MaxTagCount = 1
		p.MaxTagPlaceholder = content.View(templ.Raw("<strong>其余选项</strong>"))
	})
	multiCase("tags-utf16", func(p *selectbox.Props[[]string]) { p.MaxTagTextLength = option.Some(6.0) })
	multiCase("tags-icons", func(p *selectbox.Props[[]string]) {
		p.RemoveIcon = content.Text("REMOVE")
		p.MenuItemSelectedIcon = content.Text("YES")
	})
	multiCase("tags-icons-null", func(p *selectbox.Props[[]string]) {
		p.RemoveIcon = content.Null()
		p.MenuItemSelectedIcon = content.Null()
	})
	multiCase("tags-icons-zero", func(p *selectbox.Props[[]string]) {
		p.RemoveIcon = content.Number(0)
		p.MenuItemSelectedIcon = content.Number(0)
	})
	// A genuine Go child uses the same owned lifecycle as prepared labels.
	singleCase("prefix-child", func(p *selectbox.Props[*string]) {
		p.Prefix = content.View(checkbox.New(checkbox.Props{ID: "select85-prefix-checkbox"}, antgo.Text("Go 前缀")))
	})
	scenarios = append(scenarios, Scenario{ID: "select-audit-model-tick", Title: "独立模型通知", Content: checkbox.New(checkbox.Props{ID: "select85-model-tick", Bind: state.Bind(state.New("select85-model-tick-value", false))}, antgo.Text("独立更新"))})
	return scenarios
}
func cloneSelect85Options(options []selectbox.Option) []selectbox.Option {
	return append([]selectbox.Option{}, options...)
}
