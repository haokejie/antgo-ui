package autocompletedemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/autocomplete"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strconv"
	"strings"
)

func suggestions(mux *http.ServeMux, app *antgo.App, name string, p autocomplete.Props[string], search func(string) []autocomplete.SearchOption, custom ...templ.Component) (templ.Component, error) {
	source, err := selectbox.NewOptionsSource("/queries/autocomplete-"+name, func(_ context.Context, e autocomplete.SearchChange) ([]autocomplete.SearchOption, error) {
		if e.Search == "" {
			return nil, nil
		}
		return search(e.Search), nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(source.Path(), app.EventHandler(source))
	p.OptionsSource = source
	return autocomplete.New(p, custom...), nil
}
func repeat(text string) []autocomplete.SearchOption {
	var items []autocomplete.SearchOption
	for i := 1; i <= 3; i++ {
		value := strings.Repeat(text, i)
		items = append(items, autocomplete.SearchOption{Value: value, Label: value})
	}
	return items
}
func fields(mux *http.ServeMux, app *antgo.App, name string, props ...autocomplete.Props[string]) (templ.Component, error) {
	var items []templ.Component
	for i, p := range props {
		p.Style = width("200px")
		item, err := suggestions(mux, app, name+strconv.Itoa(i), p, repeat)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return stack(items...), nil
}

// Demo: basic
func Basic(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return fields(
		mux,
		app,
		"basic",
		autocomplete.Props[string]{Placeholder: "input here"},
		autocomplete.Props[string]{Placeholder: "control mode", Bind: state.Bind(state.New("autocomplete-controlled", ""))},
	)
}

// Demo: options
func Options(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return suggestions(mux, app, "email", autocomplete.Props[string]{Placeholder: "input here", Style: width("200px")}, func(text string) []autocomplete.SearchOption {
		if strings.Contains(text, "@") {
			return nil
		}
		var results []autocomplete.SearchOption
		for _, domain := range []string{"gmail.com", "163.com", "qq.com"} {
			address := text + "@" + domain
			results = append(results, autocomplete.SearchOption{Value: address, Label: address})
		}
		return results
	})
}

// Demo: custom
func Custom(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return suggestions(
		mux,
		app,
		"custom",
		autocomplete.Props[string]{Style: width("200px")},
		repeat,
		input.TextArea(input.TextAreaProps{Placeholder: "input here", Style: semantic.Style{"height": "50px"}}),
	)
}

// Demo: non-case-sensitive
func NonCaseSensitive() templ.Component {
	value := expr.Get(expr.Get(expr.Value(), expr.Literal("option")), expr.Literal("value"))
	query := expr.Get(expr.Value(), expr.Literal("inputValue"))
	filter := expr.Call("includes", expr.Upper(value), expr.Upper(query))
	return autocomplete.New(autocomplete.Props[string]{
		Style:       width("200px"),
		Placeholder: "try to type ‘b’",
		ShowSearch:  autocomplete.SearchConfig{FilterOption: filter},
		Options:     []autocomplete.Option{{Value: "Burns Bay Road"}, {Value: "Downing Street"}, {Value: "Wall Street"}},
	})
}

// Demo: certain-category
func CertainCategory() templ.Component {
	item := func(name string, count int) autocomplete.Option {
		return autocomplete.Option{
			Value: name,
			Label: content.View(flex.New(flex.Props{Justify: "space-between"}, antgo.Text(name), row(userIcon(), antgo.Text(strconv.Itoa(count))))),
		}
	}
	groups := []autocomplete.Option{
		{
			Label:   content.Text("Libraries"),
			Options: []autocomplete.Option{item("AntDesign", 10000), item("AntDesign UI", 10600)},
		},
		{
			Label:   content.Text("Solutions"),
			Options: []autocomplete.Option{item("AntDesign UI FAQ", 60100), item("AntDesign FAQ", 30010)},
		},
		{Label: content.Text("Articles"), Options: []autocomplete.Option{item("AntDesign design language", 100000)}}}
	return autocomplete.New(
		autocomplete.Props[string]{
			Style:                 width("250px"),
			Options:               groups,
			Size:                  config.Large,
			PopupMatchSelectWidth: 500,
			PrepareContent:        true,
			Virtual:               option.Some(false),
		},
		input.New(input.Props{Placeholder: "input here", Size: "large", Suffix: content.View(searchIcon())}),
	)
}

// Demo: uncertain-category
func UncertainCategory(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return suggestions(mux, app, "categories", autocomplete.Props[string]{Style: width("300px"), PopupMatchSelectWidth: 500}, func(text string) []autocomplete.SearchOption {
		var items []autocomplete.SearchOption
		for i := range 5 {
			category := text + strconv.Itoa(i)
			items = append(
				items,
				autocomplete.SearchOption{Value: category, Label: fmt.Sprintf("%s in %s · %d results", text, category, 100+i*17)},
			)
		}
		return items
	}, input.New(input.Props{Placeholder: "input here", Size: "large", Suffix: content.View(searchIcon())}))
}

// Demo: status
func Status(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return fields(mux, app, "status", autocomplete.Props[string]{Status: "error"}, autocomplete.Props[string]{Status: "warning"})
}

// Demo: variant
func Variant(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return fields(
		mux,
		app,
		"variant",
		autocomplete.Props[string]{Placeholder: "Outlined"},
		autocomplete.Props[string]{Variant: config.Filled, Placeholder: "Filled"},
		autocomplete.Props[string]{Variant: config.Borderless, Placeholder: "Borderless"},
		autocomplete.Props[string]{Variant: config.Underlined, Placeholder: "Underlined"},
	)
}

// Demo: allowClear
func AllowClear(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return fields(
		mux,
		app,
		"clear",
		autocomplete.Props[string]{Placeholder: "UnClearable", AllowClear: false},
		autocomplete.Props[string]{
			Placeholder: "Customized clear icon",
			AllowClear:  autocomplete.ClearOptions{ClearIcon: content.View(clearIcon())},
		},
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	opts := []autocomplete.Option{{Value: "Burns Bay Road"}, {Value: "Downing Street"}, {Value: "Wall Street"}}
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(autocomplete.Props[string]).Size == config.Large {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border-color": "#722ed1"}}}
		}
		return semantic.Slots{}
	}
	return stack(autocomplete.New(autocomplete.Props[string]{
		Options:     opts,
		Placeholder: "object styles",
		Style:       width("260px"),
		Styles:      semantic.Styles{"root": {"border-radius": "4px"}},
		PopupStyle:  semantic.Style{"border": "1px solid #1890ff", "background-color": "rgba(240,240,240,.85)"},
	}),
		autocomplete.New(autocomplete.Props[string]{
			Options:         opts,
			Placeholder:     "function styles",
			Size:            config.Large,
			Style:           width("260px"),
			ResolveSemantic: resolve,
		}))
}

func userIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 21a8.5 8.5 0 0 0-17 0M12 3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9"/></svg></span>`)
}

func searchIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 17l5 5M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15"/></svg></span>`)
}

func clearIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h18v18H3zM8 8l8 8m0-8l-8 8"/></svg></span>`)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "flex-start"}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"}, items...)
}

func width(size string) semantic.Style { return semantic.Style{"width": size, "max-width": "100%"} }
