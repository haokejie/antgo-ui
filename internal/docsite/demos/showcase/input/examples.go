package inputdemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/selectbox"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/components/switcher"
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
	"strconv"
	"strings"
)

// Demo: basic
func Basic() templ.Component {
	return input.New(input.Props{Placeholder: "Basic usage"})
}

// Demo: size
func Size() templ.Component {
	field := func(size string, placeholder string) templ.Component {
		return input.New(input.Props{Size: size, Placeholder: placeholder, Prefix: content.View(userIcon())})
	}
	return column(field("large", "large size"), field("", "default size"), field("small", "small size"))
}

// Demo: variant
func Variant() templ.Component {
	field := func(name string) templ.Component {
		return input.New(input.Props{Variant: config.Variant(strings.ToLower(name)), Placeholder: name})
	}
	return column(
		field("Outlined"),
		field("Filled"),
		field("Borderless"),
		field("Underlined"),
		input.Search(input.SearchProps{Props: input.Props{Placeholder: "Filled", Variant: config.Filled}}),
	)
}

// Demo: compact-style
func CompactStyle() templ.Component {
	compact := func(items ...templ.Component) templ.Component {
		return space.Compact(space.CompactProps{Block: true}, items...)
	}
	return column(
		compact(input.New(input.Props{DefaultValue: option.Some("26888888")})),
		compact(
			input.New(input.Props{Style: width("20%"), DefaultValue: option.Some("0571")}),
			input.New(input.Props{Style: width("80%"), DefaultValue: option.Some("26888888")}),
		),
		compact(
			space.Addon(space.AddonProps{}, antgo.Text("https://")),
			input.Search(input.SearchProps{Props: input.Props{Placeholder: "input search text", AllowClear: true}}),
		),
		compact(
			input.New(input.Props{DefaultValue: option.Some("Combine input and button")}),
			button.New(button.Props{Type: button.Primary}, antgo.Text("Submit")),
		),
		compact(
			selectbox.New(selectbox.Props[*string]{
				DefaultValue: option.Some(ptr("zhejiang")),
				Options:      []selectbox.Option{{Value: "zhejiang", Label: content.Text("Zhejiang")}, {Value: "jiangsu", Label: content.Text("Jiangsu")}},
			}),
			input.New(input.Props{DefaultValue: option.Some("Xihu District, Hangzhou")}),
		),
		space.Compact(
			space.CompactProps{Size: config.Large},
			space.Addon(space.AddonProps{}, searchIcon()),
			input.New(input.Props{Placeholder: "large size"}),
			input.New(input.Props{Placeholder: "another input"}),
		))
}

// Demo: search-input
func SearchInput() templ.Component {
	search := func(clear bool, enter any, size string, suffix content.Node) templ.Component {
		return input.Search(input.SearchProps{
			Props:       input.Props{Placeholder: "input search text", AllowClear: clear, Size: size, Suffix: suffix, Style: width("200px")},
			EnterButton: enter,
		})
	}
	empty := content.Node{}
	return stack(
		search(false, nil, "", empty),
		search(true, nil, "", empty),
		space.Compact(space.CompactProps{}, space.Addon(space.AddonProps{}, antgo.Text("https://")), search(true, nil, "", empty)),
		search(false, true, "", empty),
		search(true, content.Text("Search"), "large", empty),
		search(false, content.Text("Search"), "large", content.View(micIcon())),
	)
}

// Demo: search-input-loading
func SearchInputLoading() templ.Component {
	search := func(text string, enter any, size string) templ.Component {
		return input.Search(input.SearchProps{Props: input.Props{Placeholder: text, Size: size}, Loading: true, EnterButton: enter})
	}
	return column(
		search("input search loading default", nil, ""),
		search("input search loading with enterButton", true, ""),
		search("input search text", content.Text("Search"), "large"),
	)
}

// Demo: textarea
func Textarea() templ.Component {
	return column(
		input.TextArea(input.TextAreaProps{Rows: option.Some(4)}),
		input.TextArea(input.TextAreaProps{Rows: option.Some(4), Placeholder: "maxLength is 6", MaxLength: option.Some(6)}),
	)
}

// Demo: autosize-textarea
func AutosizeTextarea() templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 24},
		input.TextArea(input.TextAreaProps{Placeholder: "Autosize height based on content lines", AutoSize: true}),
		input.TextArea(input.TextAreaProps{
			Placeholder: "Autosize height with minimum and maximum number of lines",
			AutoSize:    input.AutoSizeOptions{MinRows: option.Some(2.0), MaxRows: option.Some(6.0)},
		}),
		input.TextArea(input.TextAreaProps{
			Placeholder: "Controlled autosize",
			Bind:        state.Bind(state.New("autosize-text", "")),
			AutoSize:    input.AutoSizeOptions{MinRows: option.Some(3.0), MaxRows: option.Some(5.0)},
		}))
}

// Demo: otp
func Otp() templ.Component {
	item := func(label string, p input.OTPProps) templ.Component {
		return column(element.New("strong", element.Props{}, antgo.Text(label)), input.OTP(p))
	}
	separator := func(i int) templ.Component {
		return element.New("span", element.Props{Style: semantic.Style{"color": []string{"blue", "red"}[i%2]}}, antgo.Text("—"))
	}
	return stack(item("With formatter (Upcase)", input.OTPProps{Formatter: expr.Upper(expr.Value())}),
		item("With Disabled", input.OTPProps{Disabled: option.Some(true)}), item("With Length (8)", input.OTPProps{Length: option.Some(8.0)}),
		item("With variant", input.OTPProps{Variant: config.Filled}), item("With custom display character", input.OTPProps{Mask: "🔒"}),
		item("With custom ReactNode separator", input.OTPProps{Separator: content.Text("/")}), item("With custom function separator", input.OTPProps{Separator: separator}))
}

// Demo: tooltip
func Tooltip(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	hint := state.New("input-number-hint", "Input a number")
	format := func(text string) string {
		if text == "" {
			return "Input a number"
		}
		if _, err := strconv.ParseFloat(text, 64); err != nil {
			return "Invalid number"
		}
		parts := strings.SplitN(text, ".", 2)
		digits := strings.TrimPrefix(parts[0], "-")
		for i := len(digits) - 3; i > 0; i -= 3 {
			digits = digits[:i] + "," + digits[i:]
		}
		if strings.HasPrefix(parts[0], "-") {
			digits = "-" + digits
		}
		parts[0] = digits
		return strings.Join(parts, ".")
	}
	change, err := event.NewEndpoint[input.Change]("/actions/number-hint", func(_ context.Context, e input.Change) (event.Result, error) {
		return event.Result{Commands: []event.Command{event.Send(state.Set(hint, format(e.Value)))}}, nil
	})
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	title := input.New(input.Props{
		Bind:     state.Bind(hint),
		ReadOnly: true,
		Variant:  config.Borderless,
		Style:    semantic.Style{"padding": "0", "color": "inherit", "width": "175px", "pointer-events": "none"},
	})
	return tooltip.New(
		tooltip.Props{Title: content.View(title), Placement: "topLeft"},
		input.New(input.Props{Placeholder: "Input a number", OnChange: change.Binding(), MaxLength: option.Some(16), Style: width("200px")}),
	), nil
}

// Demo: presuffix
func Presuffix() templ.Component {
	info := tooltip.New(tooltip.Props{Title: content.Text("Extra information")}, element.New("span", element.Props{}, infoIcon()))
	return column(
		input.New(input.Props{Placeholder: "Enter your username", Prefix: content.View(userIcon()), Suffix: info}),
		input.New(input.Props{Prefix: content.Text("￥"), Suffix: content.Text("RMB")}),
		input.New(input.Props{Prefix: content.Text("￥"), Suffix: content.Text("RMB"), Disabled: option.Some(true)}),
		input.Password(input.PasswordProps{Props: input.Props{Placeholder: "input password support suffix", Suffix: content.View(lockIcon())}}),
	)
}

// Demo: password-input
func PasswordInput() templ.Component {
	visible := state.New("password-visible", false)
	base := input.Props{Placeholder: "input password"}
	return column(input.Password(input.PasswordProps{Props: base}),
		input.Password(input.PasswordProps{Props: base, IconRender: func(show bool) content.Node {
			if show {
				return content.View(eyeIcon())
			}
			return content.View(invisibleIcon())
		}}),
		flex.New(flex.Props{Class: "input-demo-visibility", Gap: "small", Align: "center"},
			input.Password(input.PasswordProps{Props: base, VisibilityToggle: input.VisibilityToggle{Bind: state.Bind(visible)}}),
			button.New(button.Props{OnClick: event.Do[button.Click](state.Toggle(visible)), Style: semantic.Style{"width": "80px"}},
				element.New("span", element.Props{Class: "show-password"}, antgo.Text("Show")),
				element.New("span", element.Props{Class: "hide-password"}, antgo.Text("Hide"))),
		),
		input.Password(input.PasswordProps{Props: input.Props{Placeholder: "disabled input password", Disabled: option.Some(true)}}))
}

// Demo: allowClear
func AllowClear() templ.Component {
	return column(
		input.New(input.Props{Placeholder: "input with clear icon", AllowClear: true}),
		input.TextArea(input.TextAreaProps{Placeholder: "textarea with clear icon", AllowClear: true}),
	)
}

// Demo: show-count
func ShowCount() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: 32},
		input.New(input.Props{ShowCount: true, MaxLength: option.Some(20)}),
		input.TextArea(input.TextAreaProps{ShowCount: true, MaxLength: option.Some(100), Placeholder: "can resize"}),
		input.TextArea(input.TextAreaProps{
			ShowCount:   true,
			MaxLength:   option.Some(100),
			Placeholder: "disable resize",
			Style:       semantic.Style{"height": "120px", "resize": "none"},
		}),
	)
}

// Demo: advance-count
func AdvanceCount() templ.Component {
	count := expr.Call("length", expr.Graphemes(expr.Value()))
	value := expr.Get(expr.Value(), expr.Literal("value"))
	max := expr.Get(expr.Value(), expr.Literal("max"))
	clip := expr.Call("join", expr.Call("slice", expr.Graphemes(value), expr.Literal(0), max), expr.Literal(""))
	return column(antgo.Text("Exceed Max"), input.New(input.Props{Count: &input.CountConfig{Show: true, Max: option.Some(10.0)}, DefaultValue: option.Some("Hello, antd!")}),
		antgo.Text("Emoji count as length 1"), input.New(input.Props{Count: &input.CountConfig{Show: true, Strategy: count}, DefaultValue: option.Some("🔥🔥🔥")}),
		antgo.Text("Not exceed max"), input.New(input.Props{
			Count:        &input.CountConfig{Show: true, Max: option.Some(6.0), Strategy: count, ExceedFormatter: clip},
			DefaultValue: option.Some("🔥 antd"),
		}))
}

// Demo: status
func Status() templ.Component {
	return column(
		input.New(input.Props{Status: "error", Placeholder: "Error"}),
		input.New(input.Props{Status: "warning", Placeholder: "Warning"}),
		input.New(input.Props{Status: "error", Prefix: content.View(clockIcon()), Placeholder: "Error with prefix"}),
		input.New(input.Props{Status: "warning", Prefix: content.View(clockIcon()), Placeholder: "Warning with prefix"}),
	)
}

// Demo: focus
func Focus(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	ref := input.NewRef("input-focus-field")
	buttons := func(label string, opts input.FocusOptions) templ.Component {
		return button.New(button.Props{OnClick: event.Do[button.Click](ref.Focus(opts))}, antgo.Text(label))
	}
	actions := row(
		buttons("Focus at first", input.FocusOptions{Cursor: "start"}),
		buttons("Focus at last", input.FocusOptions{Cursor: "end"}),
		buttons("Focus to select all", input.FocusOptions{Cursor: "all"}),
		buttons("Focus prevent scroll", input.FocusOptions{PreventScroll: true}),
	)
	field := func(e switcher.Change) templ.Component {
		if e.Checked {
			return input.New(input.Props{Ref: ref, DefaultValue: option.Some("Ant Design love you!")})
		}
		return input.TextArea(input.TextAreaProps{Ref: ref, DefaultValue: option.Some("Ant Design love you!")})
	}
	change, err := updateRegion(mux, app, "input-focus-preview", field)
	if err != nil {
		return nil, err
	}
	return column(
		row(actions, switcher.New(switcher.Props{DefaultChecked: option.Some(true), OnChange: change})),
		antgo.Region("input-focus-preview", field(switcher.Change{Checked: true})),
	), nil
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(input.Props).Size == "medium" {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border-color": "#4DA8DA"}, "input": {"color": "#4DA8DA"}}}
		}
		return semantic.Slots{}
	}
	return column(input.New(input.Props{
		Placeholder: "Object",
		Name:        "input-object",
		ClassNames:  semantic.ClassNames{"root": "custom-input"},
		Styles:      semantic.Styles{"root": {"border-radius": "8px"}},
	}), input.New(input.Props{Placeholder: "Function", Name: "input-fn", Size: "medium", ResolveSemantic: resolve}),
		input.TextArea(input.TextAreaProps{DefaultValue: option.Some("TextArea"), ShowCount: true, Styles: semantic.Styles{"count": {"color": "#4DA8DA"}}}),
		input.Password(input.PasswordProps{Props: input.Props{DefaultValue: option.Some("Password"), Styles: semantic.Styles{"input": {"color": "#4DA8DA"}}}}),
		input.OTP(input.OTPProps{Size: "medium", Length: option.Some(6.0), Separator: content.Text("*")}),
		input.Search(input.SearchProps{Props: input.Props{Placeholder: "Search", Size: "large"}, ButtonStyle: semantic.Style{"color": "#4DA8DA"}}))
}

func userIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 21a8.5 8.5 0 0 0-17 0M12 3a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9"/></svg></span>`)
}

func searchIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 17l5 5M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15"/></svg></span>`)
}

func infoIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 7v.6M12 11v6"/></svg></span>`)
}

func clockIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 6v6l4 3"/></svg></span>`)
}

func lockIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h16v11H4zM7 10V7a5 5 0 0 1 10 0v3M12 14v3"/></svg></span>`)
}

func eyeIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12Q12-4 22 12 12 28 2 12ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7"/></svg></span>`)
}

func invisibleIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18M8 5a12 12 0 0 1 14 7l-3 4M16 19a12 12 0 0 1-14-7l3-4M9 9a4 4 0 0 0 6 6"/></svg></span>`)
}

func micIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 5.5a3.5 3.5 0 1 1 7 0v5a3.5 3.5 0 0 1-7 0ZM5 10a7 7 0 0 0 14 0M12 17v5"/></svg></span>`)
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

func ptr[A any](v A) *A { return &v }
