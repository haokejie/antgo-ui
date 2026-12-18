package demos

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
)

const SelectSearchExample = `optionLabel := expr.Get(expr.Get(expr.Value(), expr.Literal("option")), expr.Literal("label"))
query := expr.Get(expr.Value(), expr.Literal("inputValue"))
selectbox.New(selectbox.Props[*string]{
    Options: choices,
    ShowSearch: selectbox.SearchConfig{
        FilterOption: expr.Call("includes", expr.Lower(expr.String(optionLabel)), expr.Lower(query)),
    },
})`

var SelectSearchProfiles = []string{"empty-object", "legacy-override", "filter-sort", "group-match", "search-sort", "tags-sort", "provider-object", "provider-local-bool", "controlled", "multiple-retain", "legacy-false"}

func select87Options() []selectbox.Option {
	return []selectbox.Option{
		{Label: content.Text("Group"), Title: option.Some("group"), Options: []selectbox.Option{
			{Value: "b", Label: content.Text("Beta"), Title: option.Some("2")},
			{Value: "a", Label: content.Text("Alpha"), Title: option.Some("1")},
			{Value: "d", Label: content.Text("Disabled"), Disabled: true, Title: option.Some("4")},
		}},
		{Value: "z", Label: content.Text("Zulu"), Title: option.Some("0")},
		{Value: "e", Label: content.Text("Echo"), Title: option.Some("3")},
	}
}
func select87Get(key string) expr.Expression { return expr.Get(expr.Value(), expr.Literal(key)) }
func select87Filter(groups bool) expr.Expression {
	o := select87Get("option")
	match := expr.Call("includes", expr.Lower(expr.String(expr.Get(o, expr.Literal("label")))), expr.Lower(select87Get("inputValue")))
	if groups {
		return match
	}
	return expr.If(expr.Call("has", o, expr.Literal("options")), expr.Literal(false), match)
}
func select87Sort() expr.Expression {
	title := func(key string) expr.Expression {
		return expr.Number(expr.Call("coalesce", expr.Get(select87Get(key), expr.Literal("title")), expr.Literal("")))
	}
	return expr.Call("subtract", title("optionA"), title("optionB"))
}

type select87Callbacks[T any] struct {
	search, legacy event.Binding[selectbox.SearchChange]
	change         event.Binding[selectbox.Change[T]]
	selected       event.Binding[selectbox.Selection]
	clear          event.Binding[selectbox.Clear]
}

func select87Event[E any](mux *http.ServeMux, app *antgo.App, path string) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E](path, func(context.Context, E) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
func select87Register[T any](mux *http.ServeMux, app *antgo.App, profile string) (select87Callbacks[T], error) {
	c := select87Callbacks[T]{}
	base := "/events/select87/" + profile + "/"
	var err error
	if c.search, err = select87Event[selectbox.SearchChange](mux, app, base+"search"); err != nil {
		return c, err
	}
	if c.legacy, err = select87Event[selectbox.SearchChange](mux, app, base+"legacy-search"); err != nil {
		return c, err
	}
	if c.change, err = select87Event[selectbox.Change[T]](mux, app, base+"change"); err != nil {
		return c, err
	}
	if c.selected, err = select87Event[selectbox.Selection](mux, app, base+"select"); err != nil {
		return c, err
	}
	if c.clear, err = select87Event[selectbox.Clear](mux, app, base+"clear"); err != nil {
		return c, err
	}
	return c, nil
}
func select87Target[T any](profile string, c select87Callbacks[T], audit bool) templ.Component {
	p := selectbox.Props[T]{ID: "select87-" + profile, Options: select87Options(), Virtual: option.Some(false), ShowSearch: selectbox.SearchConfig{}, AllowClear: true, Placeholder: "输入文字搜索", Style: semantic.Style{"width": "320px", "max-width": "100%"}, OnSearch: c.search, OnChange: c.change, OnSelect: c.selected, OnClear: c.clear}
	switch profile {
	case "legacy-override":
		p.SearchValue = option.Some("legacy")
		p.FilterOption = false
		p.FilterSort = expr.Call("multiply", select87Sort(), expr.Literal(-1))
		p.OptionFilterProp = []string{"value"}
		p.AutoClearSearchValue = option.Some(true)
		p.OnSearch = c.legacy
		p.ShowSearch = selectbox.SearchConfig{SearchValue: option.Some("a"), FilterOption: true, FilterSort: select87Sort(), OptionFilterProp: []string{"label"}, AutoClearSearchValue: option.Some(false), OnSearch: c.search}
	case "filter-sort":
		p.ShowSearch = selectbox.SearchConfig{FilterOption: select87Filter(false), FilterSort: select87Sort(), OnSearch: c.search}
	case "group-match":
		p.ShowSearch = selectbox.SearchConfig{FilterOption: select87Filter(true)}
	case "search-sort":
		p.ShowSearch = selectbox.SearchConfig{FilterOption: false, FilterSort: expr.Call("multiply", select87Sort(), expr.If(expr.Call("equal", select87Get("searchValue"), expr.Literal("reverse")), expr.Literal(-1), expr.Literal(1)))}
	case "tags-sort":
		p.TokenSeparators = []string{","}
		p.Mode = selectbox.Tags
		p.ShowSearch = selectbox.SearchConfig{FilterOption: false, FilterSort: expr.Call("subtract", expr.Call("length", expr.String(expr.Get(select87Get("optionA"), expr.Literal("label")))), expr.Call("length", expr.String(expr.Get(select87Get("optionB"), expr.Literal("label")))))}
	case "provider-object", "provider-local-bool":
		p.ShowSearch = nil
		if profile == "provider-object" {
			p.OnSearch = c.legacy
		}
		if profile == "provider-local-bool" {
			p.ShowSearch = true
		}
		icon := content.View(icons.SearchOutlined())
		if audit {
			icon = content.Text("FIND")
		}
		return config.Provider(config.Props{Select: &config.SelectConfig{ShowSearch: config.SelectSearchConfig{OptionFilterProp: []string{"label"}, SearchIcon: icon, OnSearch: c.search}}}, selectbox.New(p))
	case "controlled":
		p.ShowSearch = selectbox.SearchConfig{SearchValue: option.Some("a"), OptionFilterProp: []string{"label"}}
	case "multiple-retain":
		p.Mode = selectbox.Multiple
		p.ShowSearch = selectbox.SearchConfig{AutoClearSearchValue: option.Some(false), OptionFilterProp: []string{"label"}}
	case "legacy-false":
		p.ShowSearch = false
		p.SearchValue = option.Some("a")
	}
	return selectbox.New(p)
}

// SelectSearchScenarios keeps stress/transaction controls out of normal demos.
func SelectSearchScenarios(mux *http.ServeMux, app *antgo.App) (map[string]Scenario, []Scenario, error) {
	all := map[string]Scenario{}
	var normal []Scenario
	for _, profile := range SelectSearchProfiles {
		var target, ordinary templ.Component
		if profile == "tags-sort" || profile == "multiple-retain" {
			c, err := select87Register[[]string](mux, app, profile)
			if err != nil {
				return nil, nil, err
			}
			target = select87Target(profile, c, true)
			ordinary = select87Target(profile, c, false)
		} else {
			c, err := select87Register[*string](mux, app, profile)
			if err != nil {
				return nil, nil, err
			}
			target = select87Target(profile, c, true)
			ordinary = select87Target(profile, c, false)
		}
		body := target
		if profile == "filter-sort" {
			var controls []templ.Component
			for _, kind := range []string{"refresh", "fail"} {
				endpoint, err := event.NewEndpoint[button.Click]("/actions/select87-"+kind, func(context.Context, button.Click) (event.Result, error) {
					return event.Result{Fragments: []event.Fragment{event.Replace("select87-region", target)}}, nil
				}, event.WithRegions("select87-region"))
				if err != nil {
					return nil, nil, err
				}
				mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
				controls = append(controls, button.New(button.Props{ID: "select87-" + kind, OnClick: endpoint.Binding()}, antgo.Text(kind)))
			}
			body = antgo.Group(antgo.Region("select87-region", target), space.New(space.Props{Wrap: true, Size: 8}, controls...))
		}
		title := "本地搜索规则"
		description := "搜索配置可声明同步过滤与排序；选择结果保留原始值和选项信息。"
		all[profile] = Scenario{ID: "select-search-" + profile, Title: title, Description: description, Content: body}
		if profile == "filter-sort" || profile == "multiple-retain" {
			normal = append(normal, Scenario{ID: "select-search-" + profile, Title: title, Description: description, Content: ordinary})
		}
	}
	return all, normal, nil
}
