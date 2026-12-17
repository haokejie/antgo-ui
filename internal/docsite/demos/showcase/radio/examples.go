package radiodemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"slices"
)

func highlight(info semantic.Info) semantic.Slots {
	colors := semantic.Styles{
		"icon":  {"border-color": "#faad14"},
		"label": {"color": "var(--ant-color-text-disabled)", "font-weight": "bold"},
	}
	if info.Props.(radio.Props).Checked.Or(false) {
		colors["icon"]["background-color"] = "#faad14"
		colors["label"]["color"] = "#faad14"
	}
	return semantic.Slots{ClassNames: semantic.ClassNames{"root": "styled-option"}, Styles: colors}
}

func options(names ...string) []radio.GroupOption[string] {
	var items []radio.GroupOption[string]
	for _, name := range names {
		items = append(items, radio.GroupOption[string]{Value: name, Label: antgo.Text(name)})
	}
	return items
}
func cities(size config.Size, solid bool, selected, disabled string) templ.Component {
	items := options("Hangzhou", "Shanghai", "Beijing", "Chengdu")
	for i := range items {
		items[i].Value = string(rune('a' + i))
		if items[i].Value == disabled {
			items[i].Disabled = option.Some(true)
		}
	}
	p := radio.GroupProps[string]{
		Options:      items,
		OptionType:   radio.ButtonOption,
		DefaultValue: option.Some(&selected),
		Size:         size,
		Disabled:     option.Some(disabled == "all"),
	}
	if solid {
		p.ButtonStyle = radio.Solid
	}
	return radio.Group(p)
}

// Demo: basic
func Basic() templ.Component {
	return radio.New(radio.Props{}, antgo.Text("Radio"))
}

// Demo: disabled
func Disabled() templ.Component {
	disabled := state.New("radio-disabled-example", true)
	return stack(
		row(
			radio.New(radio.Props{DisabledWhen: state.Truth(disabled)}, antgo.Text("Disabled")),
			radio.New(radio.Props{DefaultChecked: option.Some(true), DisabledWhen: state.Truth(disabled)}, antgo.Text("Disabled")),
		),
		toggle("Toggle disabled", disabled),
	)
}

// Demo: radiogroup
func Radiogroup() templ.Component {
	var items []radio.GroupOption[int]
	for i, name := range []string{"LineChart", "DotChart", "BarChart", "PieChart"} {
		symbol := element.New(
			"span",
			element.Props{Style: semantic.Style{"font-size": "18px"}},
			[]templ.Component{lineChartIcon(), dotChartIcon(), barChartIcon(), pieChartIcon()}[i],
		)
		label := flex.New(flex.Props{Orientation: flex.Vertical, Gap: "small", Align: "center"}, symbol, antgo.Text(name))
		items = append(items, radio.GroupOption[int]{Value: i + 1, Label: label, Class: fmt.Sprintf("option-%d", i+1)})
	}
	return radio.Group(radio.GroupProps[int]{Options: items, DefaultValue: option.Some(ptr(1))})
}

// Demo: radiogroup-more
func RadiogroupMore(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	items := options("Option A", "Option B", "Option C", "More...")
	for i := range items {
		items[i].Style = semantic.Style{"height": "32px", "line-height": "32px"}
	}
	items[3].Label = row(antgo.Text("More..."), antgo.Region("radio-more-input"))
	change, err := updateRegion(mux, app, "radio-more-input", func(e radio.GroupChange[string]) templ.Component {
		if e.Value != nil && *e.Value == "More..." {
			return input.New(input.Props{Variant: "filled", Placeholder: "please input", Style: width("120px")})
		}
		return antgo.Text("")
	})
	if err != nil {
		return nil, err
	}
	return flex.New(flex.Props{Gap: "large", Wrap: true, Align: "flex-start"},
		radio.Group(radio.GroupProps[string]{Options: items, Vertical: true, DefaultValue: option.Some(ptr("Option A")), OnChange: change}),
		radio.Group(radio.GroupProps[string]{Options: options("Apple", "Pear", "Orange"), Vertical: true, OptionType: radio.ButtonOption})), nil
}

// Demo: radiogroup-block
func RadiogroupBlock() templ.Component {
	fruit := options("Apple", "Pear", "Orange")
	return column(radio.Group(radio.GroupProps[string]{Block: true, Options: fruit, DefaultValue: option.Some(ptr("Apple"))}),
		radio.Group(radio.GroupProps[string]{
			Block:        true,
			Options:      fruit,
			DefaultValue: option.Some(ptr("Apple")),
			OptionType:   radio.ButtonOption,
			ButtonStyle:  radio.Solid,
		}),
		radio.Group(radio.GroupProps[string]{Block: true, Options: fruit, DefaultValue: option.Some(ptr("Pear")), OptionType: radio.ButtonOption}))
}

// Demo: radiogroup-options
func RadiogroupOptions() templ.Component {
	fruit := options("Apple", "Pear", "Orange")
	disabled := slices.Clone(fruit)
	disabled[2].Disabled = option.Some(true)
	return stack(radio.Group(radio.GroupProps[string]{Options: fruit, DefaultValue: option.Some(ptr("Apple"))}),
		radio.Group(radio.GroupProps[string]{Options: disabled, DefaultValue: option.Some(ptr("Apple"))}),
		radio.Group(radio.GroupProps[string]{Options: fruit, DefaultValue: option.Some(ptr("Apple")), OptionType: radio.ButtonOption}),
		radio.Group(radio.GroupProps[string]{
			Options:      disabled,
			DefaultValue: option.Some(ptr("Apple")),
			OptionType:   radio.ButtonOption,
			ButtonStyle:  radio.Solid,
		}))
}

// Demo: radiobutton
func Radiobutton() templ.Component {
	return stack(cities("", false, "a", ""), cities("", false, "a", "b"), cities("", false, "a", "all"))
}

// Demo: radiogroup-with-name
func RadiogroupWithName() templ.Component {
	return radio.Group(radio.GroupProps[int]{
		Name:         option.Some("radiogroup"),
		DefaultValue: option.Some(ptr(1)),
		Options: []radio.GroupOption[int]{
			{Value: 1, Label: antgo.Text("A")},
			{Value: 2, Label: antgo.Text("B")},
			{Value: 3, Label: antgo.Text("C")},
			{Value: 4, Label: antgo.Text("D")},
		},
	})
}

// Demo: size
func Size() templ.Component {
	return stack(cities(config.Large, false, "a", ""), cities("", false, "a", ""), cities(config.Small, false, "a", ""))
}

// Demo: radiobutton-solid
func RadiobuttonSolid() templ.Component {
	return stack(cities("", true, "a", ""), cities("", true, "c", "b"))
}

// Demo: style-class
func StyleClass() templ.Component {
	return radio.Group(radio.GroupProps[string]{Name: option.Some("style-class"), Vertical: true, DefaultValue: option.Some(ptr("styles"))},
		radio.New(
			radio.Props{
				Value:  option.Some[any]("styles"),
				Styles: semantic.Styles{"icon": {"border-radius": "6px"}, "label": {"color": "blue"}},
			},
			antgo.Text("Object styles"),
		),
		radio.New(
			radio.Props{Value: option.Some[any]("classNames"), ResolveSemantic: highlight},
			antgo.Text("Function classNames"),
		))
}

func lineChartIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18M6 15l4-6 4 3 7-8"/></svg></span>`)
}

func dotChartIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18M8 14a2 2 0 1 0 0 .1M15 8a2 2 0 1 0 0 .1M18 14a1 1 0 1 0 0 .1"/></svg></span>`)
}

func barChartIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18M8 17v-6m5 6V4m5 13V8"/></svg></span>`)
}

func pieChartIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3v11h11a9.5 9.5 0 1 1-11-11Zm4 0v7h7a8 8 0 0 0-7-7Z"/></svg></span>`)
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
