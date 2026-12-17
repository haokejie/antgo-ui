package selectboxdemo

import (
	"context"
	"errors"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"slices"
	"strconv"
	"strings"
)

func options(names ...string) []selectbox.Option {
	var out []selectbox.Option
	for _, name := range names {
		out = append(out, selectbox.Option{Value: name, Label: content.Text(name)})
	}
	return out
}
func people() []selectbox.Option {
	return []selectbox.Option{
		{Value: "jack", Label: content.Text("Jack")},
		{Value: "lucy", Label: content.Text("Lucy")},
		{Value: "Yiminghe", Label: content.Text("yiminghe")},
		{Value: "disabled", Label: content.Text("Disabled"), Disabled: true},
	}
}
func letters(prefix string) []selectbox.Option {
	var out []selectbox.Option
	for i := 10; i < 36; i++ {
		name := strconv.FormatInt(int64(i), 36) + strconv.Itoa(i)
		out = append(out, selectbox.Option{Value: name, Label: content.Text(prefix + name)})
	}
	return out
}
func rendered[A any](mux *http.ServeMux, app *antgo.App, id string, p selectbox.Props[A], cfg selectbox.RendererConfig) (templ.Component, error) {
	p.Ref = selectbox.NewRef("select-" + id)
	cfg.Version = id + "@1"
	r, err := selectbox.NewRenderer("/queries/select-"+id, p, cfg)
	if err != nil {
		return nil, err
	}
	mux.Handle(r.Path(), app.EventHandler(r))
	return r.Select(), nil
}

// Demo: basic
func Basic() templ.Component {
	field := func(p selectbox.Props[*string]) templ.Component {
		p.DefaultValue = option.Some(ptr("lucy"))
		p.Style = width("120px")
		return selectbox.New(p)
	}
	return row(
		field(selectbox.Props[*string]{Options: people()}),
		field(selectbox.Props[*string]{Options: people()[1:2], Disabled: option.Some(true)}),
		field(selectbox.Props[*string]{Options: people()[1:2], Loading: true}),
		field(selectbox.Props[*string]{Options: people()[1:2], AllowClear: true, Placeholder: "select it"}),
	)
}

// Demo: search
func Search() templ.Component {
	items := append(people()[:2], selectbox.Option{Value: "tom", Label: content.Text("Tom")})
	return selectbox.New(selectbox.Props[*string]{
		ShowSearch:  selectbox.SearchConfig{OptionFilterProp: []string{"label"}},
		Placeholder: "Select a person",
		Options:     items,
		Style:       width("200px"),
	})
}

// Demo: search-filter-option
func SearchFilterOption() templ.Component {
	label := expr.Get(expr.Get(expr.Value(), expr.Literal("option")), expr.Literal("label"))
	query := expr.Get(expr.Value(), expr.Literal("inputValue"))
	filter := expr.Call("includes", expr.Lower(label), expr.Lower(query))
	return selectbox.New(selectbox.Props[*string]{
		ShowSearch:  selectbox.SearchConfig{FilterOption: filter},
		Placeholder: "Select a person",
		Options: []selectbox.Option{
			{Value: "1", Label: content.Text("Jack")},
			{Value: "2", Label: content.Text("Lucy")},
			{Value: "3", Label: content.Text("Tom")},
		},
		Style: width("200px"),
	})
}

// Demo: search-multi-field
func SearchMultiField() templ.Component {
	var items []selectbox.Option
	for i, name := range []string{"a11", "b22", "c33", "d44"} {
		items = append(
			items,
			selectbox.Option{Data: map[string]string{"value": name, "label": name, "otherField": []string{"c11", "b11", "b33", "d44"}[i]}},
		)
	}
	return selectbox.New(selectbox.Props[*string]{
		ShowSearch:  selectbox.SearchConfig{OptionFilterProp: []string{"label", "otherField"}},
		Placeholder: "Select an option",
		Options:     items,
		Style:       width("200px"),
	})
}

// Demo: multiple
func Multiple() templ.Component {
	field := func(disabled bool) templ.Component {
		return selectbox.New(selectbox.Props[[]string]{
			Mode:         selectbox.Multiple,
			DefaultValue: option.Some([]string{"a10", "c12"}),
			Options:      letters(""),
			Placeholder:  "Please select",
			Style:        width("100%"),
			AllowClear:   !disabled,
			Disabled:     option.Some(disabled),
		})
	}
	return column(field(false), field(true))
}

// Demo: size
func Size(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(mux, app, "size", "medium", []string{"large", "medium", "small"}, func(label string) templ.Component {
		size := config.Size(label)
		field := func(mode selectbox.Mode) templ.Component {
			return selectbox.New(selectbox.Props[[]string]{
				Mode:         mode,
				Size:         size,
				Options:      letters(""),
				DefaultValue: option.Some([]string{"a10", "c12"}),
				Placeholder:  "Please select",
				Style:        width("100%"),
			})
		}
		return column(
			selectbox.New(selectbox.Props[*string]{Size: size, DefaultValue: option.Some(ptr("a1")), Style: width("200px"), Options: letters("")}),
			field(selectbox.Multiple),
			field(selectbox.Tags),
		)
	})
}

// Demo: option-render
func OptionRender(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	moods := []struct{ Label, Description string }{
		{"Happy", "😄 Feeling Good"},
		{"Sad", "😢 Feeling Blue"},
		{"Angry", "😡 Furious"},
		{"Cool", "😎 Chilling"},
		{"Sleepy", "😴 Need a nap"},
	}
	var opts []selectbox.Option
	for _, m := range moods {
		opts = append(opts, selectbox.Option{Value: strings.ToLower(m.Label), Label: content.Text(m.Label)})
	}
	return rendered(mux, app, "moods", selectbox.Props[[]string]{
		Mode:         selectbox.Multiple,
		Style:        width("100%"),
		Placeholder:  "Please select your current mood.",
		Options:      opts,
		DefaultValue: option.Some([]string{"happy"}),
	}, selectbox.RendererConfig{
		Option: func(_ context.Context, info selectbox.OptionRenderInfo) (content.Node, error) {
			return content.Text(moods[info.Index].Description), nil
		},
	})
}

// Demo: search-sort
func SearchSort() templ.Component {
	label := func(key string) expr.Expression {
		return expr.Lower(expr.Get(expr.Get(expr.Value(), expr.Literal(key)), expr.Literal("label")))
	}
	rank := func(key string) expr.Expression {
		text := label(key)
		first := expr.Call("codepoint", text, expr.Literal(0))
		second := expr.Call("codepoint", text, expr.Literal(1))
		third := expr.Call("codepoint", text, expr.Literal(2))
		return expr.Call(
			"add",
			expr.Call("multiply", first, expr.Literal(65536)),
			expr.Call("add", expr.Call("multiply", second, expr.Literal(256)), third),
		)
	}
	compare := expr.Call("subtract", rank("optionA"), rank("optionB"))
	return selectbox.New(selectbox.Props[*string]{
		ShowSearch:  selectbox.SearchConfig{OptionFilterProp: []string{"label"}, FilterSort: compare},
		Placeholder: "Search to Select",
		Style:       width("200px"),
		Options:     options("Not Identified", "Closed", "Communicated", "Identified", "Resolved", "Cancelled"),
	})
}

// Demo: tags
func Tags() templ.Component {
	return selectbox.New(selectbox.Props[[]string]{Mode: selectbox.Tags, Style: width("100%"), Options: letters(""), Placeholder: "Tags Mode"})
}

// Demo: optgroup
func Optgroup() templ.Component {
	groups := []selectbox.Option{
		{Label: content.Text("manager"), Options: people()[:2]},
		{Label: content.Text("engineer"), Options: options("Yiminghe", "Tom")},
	}
	return selectbox.New(selectbox.Props[*string]{DefaultValue: option.Some(ptr("lucy")), Options: groups, Style: width("200px")})
}

// Demo: coordinate
func Coordinate(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	cities := func(e selectbox.Change[string]) templ.Component {
		names := []string{"Hangzhou", "Ningbo", "Wenzhou"}
		if e.Value == "Jiangsu" {
			names = []string{"Nanjing", "Suzhou", "Zhenjiang"}
		}
		return selectbox.New(selectbox.Props[*string]{DefaultValue: option.Some(&names[0]), Options: options(names...), Style: width("140px")})
	}
	change, err := updateRegion(mux, app, "select-cities", cities)
	if err != nil {
		return nil, err
	}
	return row(
		selectbox.New(selectbox.Props[string]{
			DefaultValue: option.Some("Zhejiang"),
			Options:      options("Zhejiang", "Jiangsu"),
			OnChange:     change,
			Style:        width("140px"),
		}),
		antgo.Region("select-cities", cities(selectbox.Change[string]{Value: "Zhejiang"})),
	), nil
}

// Demo: label-in-value
func LabelInValue() templ.Component {
	type person struct {
		Value string `json:"value"`
		Label string `json:"label"`
	}
	return selectbox.New(selectbox.Props[*person]{
		LabelInValue: true,
		DefaultValue: option.Some(&person{"lucy", "Lucy (101)"}),
		Style:        width("120px"),
		Options:      []selectbox.Option{{Value: "jack", Label: content.Text("Jack (100)")}, {Value: "lucy", Label: content.Text("Lucy (101)")}},
	})
}

// Demo: automatic-tokenization
func AutomaticTokenization() templ.Component {
	return selectbox.New(selectbox.Props[[]string]{Mode: selectbox.Tags, TokenSeparators: []string{","}, Options: letters(""), Style: width("100%")})
}

// Demo: custom-tokenization
func CustomTokenization() templ.Component {
	parts := expr.Call("split", expr.Value(), expr.Literal(string(rune(34))))
	quoted := expr.Call("equal", expr.Call("remainder", expr.Index(), expr.Literal(2)), expr.Literal(1))
	plain := expr.Call("join", expr.Call("split", expr.Item(), expr.Literal(",")), expr.Literal("\n"))
	text := expr.Call("join", expr.Map(parts, expr.If(quoted, expr.Item(), plain)), expr.Literal(""))
	trimmed := expr.Map(expr.Call("split", text, expr.Literal("\n")), expr.Trim(expr.Item()))
	tokens := expr.Filter(trimmed, expr.Boolean(expr.Item()))
	return selectbox.New(selectbox.Props[[]string]{
		Mode:            selectbox.Tags,
		TokenSeparators: tokens,
		Placeholder:     "Try paste: ‘San Francisco, CA’, New York",
		Style:           width("100%"),
	})
}

// Demo: select-users
func SelectUsers(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	source, err := selectbox.NewOptionsSource("/queries/select-users", func(_ context.Context, e selectbox.SearchChange) ([]selectbox.SearchOption, error) {
		var result []selectbox.SearchOption
		for _, name := range []string{
			"Ava Swift",
			"Cole Reed",
			"Mia Blake",
			"Jake Stone",
			"Lily Lane",
			"Ryan Chase",
			"Zoe Fox",
			"Alex Grey",
			"Elle Blair",
		} {
			if strings.Contains(strings.ToLower(name), strings.ToLower(e.Search)) {
				result = append(result, selectbox.SearchOption{Value: name, Label: name})
			}
		}
		return result, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(source.Path(), app.EventHandler(source))
	return selectbox.New(selectbox.Props[[]string]{
		Mode:          selectbox.Multiple,
		OptionsSource: source,
		ShowSearch:    selectbox.SearchConfig{FilterOption: false},
		Placeholder:   "Select users",
		Style:         width("100%"),
	}), nil
}

// Demo: suffix
func Suffix() templ.Component {
	var fields []templ.Component
	for _, multiple := range []bool{false, true} {
		for i, suffix := range []content.Node{{}, content.View(smileIcon()), content.View(frownIcon())} {
			var prefix content.Node
			size := "120px"
			if i == 0 {
				prefix = content.Text("User")
				size = "200px"
			}
			if multiple {
				fields = append(
					fields,
					selectbox.New(selectbox.Props[[]string]{
						Mode:         selectbox.Multiple,
						Options:      people(),
						DefaultValue: option.Some([]string{"lucy"}),
						Prefix:       prefix,
						Suffix:       suffix,
						Style:        width(size),
						Disabled:     option.Some(i == 2),
					}),
				)
				continue
			}
			fields = append(
				fields,
				selectbox.New(selectbox.Props[*string]{
					Options:      people(),
					DefaultValue: option.Some(ptr("lucy")),
					Prefix:       prefix,
					Suffix:       suffix,
					Style:        width(size),
					Disabled:     option.Some(i == 2),
					AllowClear:   i == 0,
				}),
			)
		}
	}
	return row(fields...)
}

// Demo: custom-dropdown-menu
func CustomDropdownMenu(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type draft struct {
		Item  string
		Items []string
	}
	ref := form.NewRef("select-new-option", option.Some(draft{Items: []string{}}))
	text := input.NewRef("select-add-name")
	selected := state.New("select-custom-value", (*string)(nil))
	control := selectbox.NewRef("select-extend")
	choices := func(items []string) templ.Component {
		var buttons []templ.Component
		for _, name := range items {
			// Focus is on the custom button. Blur closes the list only when the
			// Select input owns focus, just as it does for a built-in option.
			choose := event.Do[button.Click](
				state.Set(selected, ptr(name)),
				control.Focus(selectbox.FocusOptions{PreventScroll: true}),
				control.Blur(),
			)
			buttons = append(buttons, button.New(button.Props{
				Type: button.Text, Block: true, OnClick: choose,
				Style: semantic.Style{"justify-content": "flex-start"},
			}, antgo.Text(name)))
		}
		return antgo.Group(buttons...)
	}
	add, err := event.NewEndpoint[form.Submit[draft]]("/actions/select-add-option", func(_ context.Context, e form.Submit[draft]) (event.Result, error) {
		items := e.Values.Items
		name := strings.TrimSpace(e.Values.Item)
		if name == "" {
			name = fmt.Sprintf("New item %d", len(items))
		}
		if !slices.Contains(items, name) && name != "jack" && name != "lucy" {
			items = append(items, name)
		}
		return event.Result{
			Commands:  []event.Command{event.Send(ref.SetFieldsValue(draft{Items: items})), event.Send(text.Focus())},
			Fragments: []event.Fragment{event.Replace("select-extra-options", choices(items))},
		}, nil
	}, event.WithRegions("select-extra-options"))
	if err != nil {
		return nil, err
	}
	mux.Handle(add.Path(), app.EventHandler(add))
	popup := func(_ context.Context, info selectbox.PopupRenderInfo) (content.Node, error) {
		editor := form.New(form.Props[draft]{Ref: ref, Layout: "inline", OnFinish: add.Binding(), Style: semantic.Style{"padding": "8px", "border-top": "1px solid var(--ant-color-border-secondary)"}},
			form.Item(form.ItemProps{Name: form.Path("Items"), Hidden: true}, selectbox.New(selectbox.Props[[]string]{Mode: selectbox.Tags})),
			form.Item(form.ItemProps{Name: form.Path("Item"), NoStyle: true}, input.New(input.Props{Ref: text, Placeholder: "Please enter item", Style: semantic.Style{"flex": "1", "min-width": "120px"}})),
			button.New(button.Props{Type: button.Text, HTMLType: button.Submit}, antgo.Text("+ Add item")))
		return content.View(element.New("div", element.Props{}, info.Origin(), antgo.Region("select-extra-options"), editor)), nil
	}
	return rendered(mux, app, "extend", selectbox.Props[*string]{
		Options: options("jack", "lucy"), Bind: state.Bind(selected),
		Placeholder: "custom dropdown render", Style: width("300px"),
	}, selectbox.RendererConfig{Popup: popup})
}

// Demo: hide-selected
func HideSelected(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	var change event.Binding[selectbox.Change[[]string]]
	field := func(e selectbox.Change[[]string]) templ.Component {
		var remaining []string
		for _, name := range []string{"Apples", "Nails", "Bananas", "Helicopters"} {
			if !slices.Contains(e.Value, name) {
				remaining = append(remaining, name)
			}
		}
		return selectbox.New(selectbox.Props[[]string]{
			ID:           "select-hidden-options",
			Mode:         selectbox.Multiple,
			Options:      options(remaining...),
			DefaultValue: option.Some(e.Value),
			OnChange:     change,
			Placeholder:  "Inserted are removed",
			Style:        width("100%"),
		})
	}
	var err error
	change, err = updateRegion(mux, app, "select-hidden", field)
	if err != nil {
		return nil, err
	}
	return antgo.Region("select-hidden", field(selectbox.Change[[]string]{Value: []string{}})), nil
}

// Demo: variant
func Variant() templ.Component {
	pair := func(name string) templ.Component {
		v := config.Variant(strings.ToLower(name))
		return row(
			selectbox.New(selectbox.Props[*string]{Options: people(), Placeholder: name, Variant: v, Style: semantic.Style{"flex": "1"}}),
			selectbox.New(selectbox.Props[[]string]{
				Mode:         selectbox.Multiple,
				Options:      people(),
				DefaultValue: option.Some([]string{"lucy"}),
				Variant:      v,
				Style:        semantic.Style{"flex": "1"},
			}),
		)
	}
	return column(pair("Outlined"), pair("Filled"), pair("Borderless"), pair("Underlined"))
}

// Demo: custom-tag-render
func CustomTagRender(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	tagRender := func(_ context.Context, info selectbox.TagRenderInfo) (content.Node, error) {
		var color string
		if err := info.Value.Decode(&color); err != nil {
			return content.Node{}, err
		}
		var close templ.Component
		if info.Closable {
			close = button.New(
				button.Props{Type: button.Text, Size: button.Small, OnClick: event.Do[button.Click](info.OnClose)},
				closeIcon(),
			)
		}
		return content.View(tag.New(tag.Props{Color: option.Some(color)}, antgo.Text(color), close)), nil
	}
	return rendered(
		mux,
		app,
		"color-tags",
		selectbox.Props[[]string]{
			Mode:         selectbox.Multiple,
			Options:      options("gold", "lime", "green", "cyan"),
			DefaultValue: option.Some([]string{"gold", "cyan"}),
			Style:        width("100%"),
		},
		selectbox.RendererConfig{Tag: tagRender},
	)
}

// Demo: custom-label-render
func CustomLabelRender(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	label := func(_ context.Context, i selectbox.LabelRenderInfo) (content.Node, error) {
		if i.Option.IsUndefined() || i.Option.IsNull() {
			return content.Text("No option match"), nil
		}
		return i.DefaultLabel, nil
	}
	return rendered(
		mux,
		app,
		"color-label",
		selectbox.Props[*string]{Options: options("gold", "lime", "green", "cyan"), DefaultValue: option.Some(ptr("1")), Style: width("100%")},
		selectbox.RendererConfig{Label: label},
	)
}

// Demo: responsive
func Responsive(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	selected := state.New("responsive-tags", []string{"a10", "c12", "h17", "j19", "k20"})
	props := selectbox.Props[[]string]{
		Mode:        selectbox.Multiple,
		Style:       width("100%"),
		Options:     letters("Long Label: "),
		Placeholder: "Select Item...",
		MaxTagCount: "responsive",
		Bind:        state.Bind(selected),
	}
	hover := func(_ context.Context, info selectbox.RestRenderInfo) (content.Node, error) {
		var labels []string
		for _, item := range info.Omitted {
			var name string
			if err := item.Value.Decode(&name); err != nil {
				return content.Node{}, err
			}
			labels = append(labels, "Long Label: "+name)
		}
		return content.View(tooltip.New(
			tooltip.Props{Title: content.Text(strings.Join(labels, ", "))},
			element.New("span", element.Props{}, antgo.Text("Hover Me")),
		)), nil
	}
	last, err := rendered(mux, app, "responsive", props, selectbox.RendererConfig{MaxTagPlaceholder: hover})
	if err != nil {
		return nil, err
	}
	return column(
		selectbox.New(props),
		selectbox.New(selectbox.Props[[]string]{
			Mode:        selectbox.Multiple,
			Disabled:    option.Some(true),
			Options:     props.Options,
			Placeholder: props.Placeholder,
			MaxTagCount: "responsive",
		}),
		last,
	), nil
}

// Demo: big-data
func BigData() templ.Component {
	items := make([]selectbox.Option, 10000)
	for i := range items {
		value := strconv.FormatInt(int64(i), 36) + strconv.Itoa(i)
		items[i] = selectbox.Option{Value: value, Label: content.Text(value), Disabled: i == 10}
	}
	return column(
		antgo.Text("10000 Items"),
		selectbox.New(selectbox.Props[[]string]{
			Mode:        selectbox.Multiple,
			Style:       width("100%"),
			Options:     items,
			Placeholder: "Please select",
			Virtual:     option.Some(true),
		}),
	)
}

// Demo: status
func Status() templ.Component {
	return column(
		selectbox.New(selectbox.Props[*string]{Status: "error", Style: width("100%")}),
		selectbox.New(selectbox.Props[*string]{Status: "warning", Style: width("100%")}),
	)
}

// Demo: placement
func Placement(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(mux, app, "placement", "topLeft", []string{"topLeft", "topRight", "bottomLeft", "bottomRight"}, func(place string) templ.Component {
		return selectbox.New(selectbox.Props[*string]{Placement: place, Options: people(), DefaultValue: option.Some(ptr("lucy")), Style: width("120px")})
	})
}

// Demo: maxCount
func MaxCount(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	change, err := updateRegion(mux, app, "count-selected", func(e selectbox.Change[[]string]) templ.Component {
		return row(antgo.Text(fmt.Sprintf("%d / 3", len(e.Value))), downIcon())
	})
	if err != nil {
		return nil, err
	}
	return selectbox.New(selectbox.Props[[]string]{
		Mode:         selectbox.Multiple,
		MaxCount:     option.Some(3),
		DefaultValue: option.Some([]string{"Ava Swift"}),
		Suffix:       content.View(antgo.Region("count-selected", row(antgo.Text("1 / 3"), downIcon()))),
		Placeholder:  "Please select",
		Options: options(
			"Ava Swift",
			"Cole Reed",
			"Mia Blake",
			"Jake Stone",
			"Lily Lane",
			"Ryan Chase",
			"Zoe Fox",
			"Alex Grey",
			"Elle Blair",
		),
		Style:    width("100%"),
		OnChange: change,
	}), nil
}

// Demo: style-class
func StyleClass() templ.Component {
	items := options("GuangZhou", "ShenZhen")
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(selectbox.Props[*string]).Variant == config.Filled {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border": "1px solid #722ed1"}, "prefix": {"color": "#722ed1"}}}
		}
		return semantic.Slots{}
	}
	return column(
		selectbox.New(selectbox.Props[*string]{
			Options:     items,
			Prefix:      content.View(smileIcon()),
			Placeholder: "Object",
			Style:       width("300px"),
			Styles:      semantic.Styles{"prefix": {"color": "#1677ff"}, "root": {"border-radius": "8px"}},
		}),
		selectbox.New(selectbox.Props[*string]{
			Options:         items,
			Prefix:          content.View(smileIcon()),
			Variant:         config.Filled,
			Placeholder:     "Function",
			Style:           width("300px"),
			ResolveSemantic: resolve,
		}),
	)
}

func smileIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 9v.6m7-.6v.6M8 14q4 5 8 0"/></svg></span>`)
}

func frownIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 9v.6m7-.6v.6M8 17q4-5 8 0"/></svg></span>`)
}

func closeIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5l14 14M19 5 5 19"/></svg></span>`)
}

func downIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l9 10 9-10"/></svg></span>`)
}

func column(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small"}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"}, items...)
}

func choose(mux *http.ServeMux, app *antgo.App, name, current string, labels []string, render func(string) templ.Component) (templ.Component, error) {
	id := "showcase-select-" + name
	var options []radio.GroupOption[string]
	for _, label := range labels {
		options = append(options, radio.GroupOption[string]{Value: label, Label: antgo.Text(label)})
	}
	change, err := event.NewEndpoint[radio.GroupChange[string]]("/actions/"+id, func(_ context.Context, e radio.GroupChange[string]) (event.Result, error) {
		if e.Value == nil || !slices.Contains(labels, *e.Value) {
			return event.Result{}, errors.New("invalid option")
		}
		return event.Result{Fragments: []event.Fragment{event.Replace(id, render(*e.Value))}}, nil
	}, event.WithRegions(id))
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return column(
		radio.Group(radio.GroupProps[string]{
			OptionType:   radio.ButtonOption,
			Options:      options,
			DefaultValue: option.Some(&current),
			OnChange:     change.Binding(),
		}),
		antgo.Region(id, render(current)),
	), nil
}

func updateRegion[E any](mux *http.ServeMux, app *antgo.App, id string, render func(E) templ.Component) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E]("/actions/"+id, func(_ context.Context, e E) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace(id, render(e))}}, nil
	}, event.WithRegions(id))
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func width(size string) semantic.Style { return semantic.Style{"width": size, "max-width": "100%"} }

func ptr[A any](v A) *A { return &v }
