package inputnumberdemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strings"
)

// Demo: basic
func Basic() templ.Component {
	return inputnumber.New(inputnumber.Props[*float64]{Min: 1, Max: 10, DefaultValue: option.Some(ptr(3.0))})
}

// Demo: size
func Size() templ.Component {
	field := func(size config.Size) templ.Component {
		return inputnumber.New(inputnumber.Props[*float64]{Min: 1, Max: 100000, DefaultValue: option.Some(ptr(3.0)), Size: size})
	}
	return row(field(config.Large), field(""), field(config.Small))
}

// Demo: disabled
func Disabled() templ.Component {
	disabled := state.New("number-disabled", true)
	return stack(
		inputnumber.New(inputnumber.Props[*float64]{Min: 1, Max: 10, DefaultValue: option.Some(ptr(3.0)), DisabledWhen: state.Truth(disabled)}),
		toggle("Toggle disabled", disabled),
	)
}

// Demo: allow-clear
func AllowClear() templ.Component {
	return stack(
		inputnumber.New(inputnumber.Props[*float64]{AllowClear: true, DefaultValue: option.Some(ptr(100.0)), Style: width("120px")}),
		inputnumber.New(inputnumber.Props[*float64]{AllowClear: true, DefaultValue: option.Some(ptr(0.0)), Suffix: content.Text("kg"), Style: width("120px")}),
		inputnumber.New(inputnumber.Props[*float64]{AllowClear: true, Mode: inputnumber.Spinner, DefaultValue: option.Some(ptr(0.0)), Style: width("150px")}),
	)
}

// Demo: digit
func Digit() templ.Component {
	return inputnumber.New(inputnumber.Props[*string]{
		DefaultValue: option.Some(ptr("1")),
		Min:          "0",
		Max:          "10",
		Step:         "0.00000000000001",
		StringMode:   true,
		Style:        width("200px"),
	})
}

// Demo: formatter
func Formatter() templ.Component {
	value := expr.String(expr.Get(expr.Value(), expr.Literal("value")))
	parts := expr.Call("split", value, expr.Literal("."))
	integer := expr.Get(parts, expr.Literal(0))
	left := expr.Call("subtract", expr.Call("length", integer), expr.Index())
	boundary := expr.Call("equal", expr.Call("remainder", left, expr.Literal(3)), expr.Literal(0))
	comma := expr.If(
		expr.Call("and", expr.Call("greater", expr.Index(), expr.Literal(0)), boundary),
		expr.Literal(","),
		expr.Literal(""),
	)
	digits := expr.Map(expr.CodePoints(integer), expr.Call("concat", comma, expr.Item()))
	fraction := expr.If(
		expr.Call("greater", expr.Call("length", parts), expr.Literal(1)),
		expr.Call("concat", expr.Literal("."), expr.Get(parts, expr.Literal(1))),
		expr.Literal(""),
	)
	money := expr.Call("concat", expr.Literal("$ "), expr.Call("join", digits, expr.Literal("")), fraction)
	strip := func(value expr.Expression, symbol string) expr.Expression {
		return expr.Call("join", expr.Call("split", value, expr.Literal(symbol)), expr.Literal(""))
	}
	return row(
		inputnumber.New(inputnumber.Props[*float64]{DefaultValue: option.Some(ptr(1000.0)), Formatter: money, Parser: strip(strip(expr.Value(), "$ "), ",")}),
		inputnumber.New(inputnumber.Props[*float64]{
			DefaultValue: option.Some(ptr(100.0)),
			Min:          0,
			Max:          100,
			Formatter:    expr.Call("concat", value, expr.Literal("%")),
			Parser:       strip(expr.Value(), "%"),
		}))
}

// Demo: keyboard
func Keyboard(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	field := func(e checkbox.Change) templ.Component {
		return inputnumber.New(inputnumber.Props[*float64]{
			ID:           "number-keyboard-field",
			Min:          1,
			Max:          10,
			DefaultValue: option.Some(ptr(3.0)),
			Keyboard:     option.Some(e.Checked),
		})
	}
	change, err := updateRegion(mux, app, "number-keyboard", field)
	if err != nil {
		return nil, err
	}
	return row(
		antgo.Region("number-keyboard", field(checkbox.Change{Checked: true})),
		checkbox.New(checkbox.Props{DefaultChecked: option.Some(true), OnChange: change}, antgo.Text("Toggle keyboard")),
	), nil
}

// Demo: change-on-wheel
func ChangeOnWheel() templ.Component {
	return inputnumber.New(inputnumber.Props[*float64]{Min: 1, Max: 10, DefaultValue: option.Some(ptr(3.0)), ChangeOnWheel: true})
}

// Demo: variant
func Variant() templ.Component {
	field := func(name string) templ.Component {
		return inputnumber.New(inputnumber.Props[*float64]{Placeholder: name, Variant: config.Variant(strings.ToLower(name)), Style: width("200px")})
	}
	return stack(field("Outlined"), field("Filled"), field("Borderless"), field("Underlined"))
}

// Demo: spinner
func Spinner() templ.Component {
	field := func(name string) templ.Component {
		return inputnumber.New(inputnumber.Props[*float64]{
			Mode:         inputnumber.Spinner,
			Min:          1,
			Max:          10,
			DefaultValue: option.Some(ptr(3.0)),
			Placeholder:  name,
			Variant:      config.Variant(strings.ToLower(name)),
			Style:        width("150px"),
		})
	}
	return stack(field("Outlined"), field("Filled"))
}

// Demo: out-of-range
func OutOfRange() templ.Component {
	value := state.New("number-limit", ptr(99.0))
	return row(
		inputnumber.New(inputnumber.Props[*float64]{Min: 1, Max: 10, Bind: state.Bind(value)}),
		button.New(
			button.Props{Type: button.Primary, OnClick: event.Do[button.Click](state.Set(value, ptr(99.0)))},
			antgo.Text("Reset"),
		),
	)
}

// Demo: presuffix
func Presuffix() templ.Component {
	field := func(disabled bool) templ.Component {
		return inputnumber.New(inputnumber.Props[*float64]{Prefix: content.Text("￥"), Disabled: option.Some(disabled), Style: width("100%")})
	}
	return column(
		field(false),
		space.Compact(space.CompactProps{Block: true}, space.Addon(space.AddonProps{}, userIcon()), field(false)),
		field(true),
		inputnumber.New(inputnumber.Props[*float64]{Suffix: content.Text("RMB"), Style: width("100%")}),
	)
}

// Demo: status
func Status() templ.Component {
	field := func(status string, prefix content.Node) templ.Component {
		return inputnumber.New(inputnumber.Props[*float64]{Status: status, Style: width("100%"), Prefix: prefix})
	}
	return column(
		field("error", content.Node{}),
		field("warning", content.Node{}),
		field("error", content.View(clockIcon())),
		field("warning", content.View(clockIcon())),
	)
}

// Demo: focus
func Focus() templ.Component {
	ref := inputnumber.NewRef("number-focus")
	buttons := func(label string, opts input.FocusOptions) templ.Component {
		return button.New(button.Props{OnClick: event.Do[button.Click](ref.Focus(opts))}, antgo.Text(label))
	}
	actions := row(
		buttons("Focus at first", input.FocusOptions{Cursor: "start"}),
		buttons("Focus at last", input.FocusOptions{Cursor: "end"}),
		buttons("Focus to select all", input.FocusOptions{Cursor: "all"}),
		buttons("Focus prevent scroll", input.FocusOptions{PreventScroll: true}),
	)
	return column(
		actions,
		inputnumber.New(inputnumber.Props[*float64]{Ref: ref, DefaultValue: option.Some(ptr(999.0)), Style: width("100%")}),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	styles := func(info semantic.Info) semantic.Slots {
		if info.Props.(inputnumber.Props[*float64]).Size == config.Large {
			return semantic.Slots{Styles: semantic.Styles{"root": {"background-color": "rgba(250,250,250,0.5)", "border-color": "#722ed1"}}}
		}
		return semantic.Slots{}
	}
	return stack(
		inputnumber.New(inputnumber.Props[*float64]{
			Placeholder: "Object",
			Style:       width("200px"),
			Styles:      semantic.Styles{"root": {"border": "1px solid #1677ff", "border-radius": "8px"}, "input": {"font-size": "14px"}},
		}),
		inputnumber.New(inputnumber.Props[*float64]{Placeholder: "Function", Size: config.Large, Style: width("200px"), ResolveSemantic: styles}),
	)
}

func userIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 21a8.5 8.5 0 0 0-17 0M12 3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9"/></svg></span>`)
}

func clockIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 6v6l4 3"/></svg></span>`)
}

func lockIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h16v11H4zM7 10V7a5 5 0 0 1 10 0v3M12 14v3"/></svg></span>`)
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

func toggle(label string, ref state.Ref[bool]) templ.Component {
	return button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](state.Toggle(ref))}, antgo.Text(label))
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
