package mentionsdemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/avatar"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/mentions"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strings"
)

func options(users ...string) []mentions.Option {
	if len(users) == 0 {
		users = []string{"afc163", "zombieJ", "yesmeck"}
	}
	var result []mentions.Option
	for _, user := range users {
		result = append(result, mentions.Option{Value: option.Some(user), Label: content.Text(user)})
	}
	return result
}

// Demo: basic
func Basic() templ.Component {
	return mentions.New(mentions.Props{DefaultValue: option.Some("@afc163"), Options: options(), Style: width("100%")})
}

// Demo: size
func Size() templ.Component {
	return column(
		mentions.New(mentions.Props{Size: config.Large, Placeholder: "large size"}),
		mentions.New(mentions.Props{Placeholder: "default size"}),
		mentions.New(mentions.Props{Size: config.Small, Placeholder: "small size"}),
	)
}

// Demo: variant
func Variant() templ.Component {
	return column(
		mentions.New(mentions.Props{Placeholder: "Outlined"}),
		mentions.New(mentions.Props{Variant: config.Filled, Placeholder: "Filled"}),
		mentions.New(mentions.Props{Variant: config.Borderless, Placeholder: "Borderless"}),
		mentions.New(mentions.Props{Variant: config.Underlined, Placeholder: "Underlined"}),
	)
}

// Demo: async
func Async(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	var change event.Binding[mentions.Search]
	field := func(e mentions.Search) templ.Component {
		var matches []mentions.Option
		for _, name := range []string{"afc163", "zombieJ", "yesmeck", "yiminghe", "ant-design", "ant-design-bot"} {
			if strings.Contains(strings.ToLower(name), strings.ToLower(e.Text)) {
				matches = append(
					matches,
					mentions.Option{
						Value: option.Some(name),
						Label: content.View(row(avatar.New(avatar.Props{Src: content.Text("/static/docs/samples/avatar.svg")}), antgo.Text(name))),
					},
				)
			}
		}
		return mentions.New(mentions.Props{ID: "mentions-async-field", Placeholder: "input @ to mention people", Options: matches, OnSearch: change})
	}
	var err error
	change, err = updateRegion(mux, app, "mentions-async", field)
	if err != nil {
		return nil, err
	}
	return antgo.Region("mentions-async", field(mentions.Search{})), nil
}

// Demo: form
func Form() templ.Component {
	type data struct {
		Coders string
		Bio    string
	}
	ref := form.NewRef("mentions-form-example", option.Some(data{}))
	return form.New(form.Props[data]{Ref: ref},
		form.Item(
			form.ItemProps{
				Name:  form.Path("Coders"),
				Label: "Top coders",
				Rules: []form.Rule{
					form.Required("Please select two or more coders!"),
					{Pattern: "@[^ ]+.*@[^ ]+", Message: "Please select two or more coders!"},
				},
			},
			mentions.New(mentions.Props{Options: options()}),
		),
		form.Item(
			form.ItemProps{Name: form.Path("Bio"), Label: "Bio", Rules: []form.Rule{form.Required("Please input your bio!")}},
			mentions.New(mentions.Props{Options: options(), Rows: option.Some(3), Placeholder: "You can use @ to ref user here"}),
		),
		row(
			button.New(button.Props{Type: button.Primary, HTMLType: button.Submit}, antgo.Text("Submit")),
			button.New(button.Props{OnClick: event.Do[button.Click](ref.ResetFields(nil))}, antgo.Text("Reset")),
		))
}

// Demo: prefix
func Prefix() templ.Component {
	group := func(prefix string, items []mentions.Option) []mentions.Option {
		for i := range items {
			items[i].Data = map[string]string{"prefix": prefix}
		}
		return items
	}
	items := append(group("@", options()), group("#", options("1.0", "2.0", "3.0"))...)
	current := expr.Value()
	item := expr.Get(current, expr.Literal("option"))
	samePrefix := expr.Call("equal", expr.Get(current, expr.Literal("prefix")), expr.Get(item, expr.Literal("prefix")))
	text := expr.Call("lower", expr.Get(current, expr.Literal("input")))
	matches := expr.Call("includes", expr.Call("lower", expr.Get(item, expr.Literal("value"))), text)
	return mentions.New(mentions.Props{
		ID:           "mentions-prefix-field",
		Prefix:       []string{"@", "#"},
		Placeholder:  "input @ to mention people, # to mention tag",
		Options:      items,
		FilterOption: expr.Call("and", samePrefix, matches),
	})
}

// Demo: readonly
func Readonly() templ.Component {
	return column(
		mentions.New(mentions.Props{Options: options(), Disabled: option.Some(true), Placeholder: "this is disabled Mentions"}),
		mentions.New(mentions.Props{Options: options(), ReadOnly: true, Placeholder: "this is readOnly Mentions"}),
	)
}

// Demo: placement
func Placement() templ.Component {
	return mentions.New(mentions.Props{Placement: "top", Options: options(), Style: width("100%")})
}

// Demo: popupRender
func PopupRender() templ.Component {
	return mentions.New(mentions.Props{Options: options(), PopupRender: func(_ context.Context, info mentions.PopupRenderInfo) (templ.Component, error) {
		return antgo.Group(
			element.New(
				"strong",
				element.Props{Style: semantic.Style{"padding": "8px 12px", "display": "block"}},
				antgo.Text("Custom Header"),
			),
			info.Origin,
		), nil
	}})
}

// Demo: allowClear
func AllowClear() templ.Component {
	value := state.New("mentions-clear-value", "hello world")
	return column(
		mentions.New(mentions.Props{Bind: state.Bind(value), AllowClear: true}),
		mentions.New(mentions.Props{Bind: state.Bind(value), AllowClear: mentions.ClearOptions{ClearIcon: content.View(clearIcon())}}),
		mentions.New(mentions.Props{Bind: state.Bind(value), AllowClear: true, Rows: option.Some(3)}),
	)
}

// Demo: autoSize
func AutoSize() templ.Component {
	return mentions.New(mentions.Props{AutoSize: true, Options: options(), Style: width("100%")})
}

// Demo: status
func Status() templ.Component {
	return column(
		mentions.New(mentions.Props{Status: "error", DefaultValue: option.Some("@afc163"), Options: options()}),
		mentions.New(mentions.Props{Status: "warning", DefaultValue: option.Some("@afc163"), Options: options()}),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(mentions.Props).Size == config.Large {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border-color": "#722ed1", "background-color": "rgba(250,250,250,.5)"}}}
		}
		return semantic.Slots{}
	}
	return stack(
		mentions.New(mentions.Props{
			Options:     options(),
			Placeholder: "Object",
			Style:       width("300px"),
			Styles:      semantic.Styles{"root": {"border-radius": "8px", "border": "1px solid #1677ff"}},
		}),
		mentions.New(mentions.Props{
			Options:         options(),
			Size:            config.Large,
			Placeholder:     "Function",
			Style:           width("300px"),
			ResolveSemantic: resolve,
		}),
	)
}

func clearIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3h18v18H3zM8 8l8 8m0-8l-8 8"/></svg></span>`)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "flex-start"}, items...)
}

func column(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small"}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"}, items...)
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
