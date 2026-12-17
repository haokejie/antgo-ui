package cascaderdemo

import (
	"context"
	"errors"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/cascader"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"slices"
	"strconv"
	"strings"
)

func locations() []cascader.Option {
	return []cascader.Option{
		{
			Value: "zhejiang",
			Label: content.Text("Zhejiang"),
			Children: []cascader.Option{{
				Value:    "hangzhou",
				Label:    content.Text("Hangzhou"),
				Children: []cascader.Option{{Value: "xihu", Label: content.Text("West Lake")}},
			}},
		},
		{
			Value: "jiangsu",
			Label: content.Text("Jiangsu"),
			Children: []cascader.Option{{
				Value:    "nanjing",
				Label:    content.Text("Nanjing"),
				Children: []cascader.Option{{Value: "zhonghuamen", Label: content.Text("Zhong Hua Men")}},
			}},
		},
	}
}
func toys() []cascader.Option {
	var numbers []cascader.Option
	for i := range 20 {
		numbers = append(numbers, cascader.Option{Value: strconv.Itoa(i), Label: content.Text(fmt.Sprintf("Number %d", i))})
	}
	return []cascader.Option{
		{Value: "light", Label: content.Text("Light"), Children: numbers},
		{
			Value: "bamboo",
			Label: content.Text("Bamboo"),
			Children: []cascader.Option{{
				Value: "little",
				Label: content.Text("Little"),
				Children: []cascader.Option{
					{Value: "fish", Label: content.Text("Toy Fish")},
					{Value: "cards", Label: content.Text("Toy Cards")},
					{Value: "bird", Label: content.Text("Toy Bird")},
				},
			}},
		},
	}
}
func rendered(mux *http.ServeMux, app *antgo.App, name string, props cascader.Props[string]) (templ.Component, error) {
	props.ID = "cascader-" + name
	r, err := cascader.NewRenderer[string]("/queries/"+props.ID, props, cascader.RendererConfig{Version: name + "@1"})
	if err != nil {
		return nil, err
	}
	mux.Handle(r.Path(), app.EventHandler(r))
	return r.Cascader(), nil
}

// Demo: basic
func Basic() templ.Component {
	return cascader.New[string](cascader.Props[string]{Options: locations(), Placeholder: "Please select"})
}

// Demo: default-value
func DefaultValue() templ.Component {
	return cascader.New[string](cascader.Props[string]{Options: locations(), DefaultValue: option.Some([]string{"zhejiang", "hangzhou", "xihu"})})
}

// Demo: custom-trigger
func CustomTrigger() templ.Component {
	open := state.New("change-city-open", false)
	return row(
		cascader.New[string](cascader.Props[string]{Options: locations(), Placeholder: "Unselect", BindOpen: state.Bind(open)}),
		button.New(
			button.Props{Type: button.Link, OnClick: event.Do[button.Click](state.Toggle(open))},
			antgo.Text("Change city"),
		),
	)
}

// Demo: hover
func Hover(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	display := func(_ context.Context, info cascader.DisplayRenderInfo) (content.Node, error) {
		var labels []string
		if err := info.Labels.Decode(&labels); err != nil {
			return content.Node{}, err
		}
		if len(labels) == 0 {
			return content.Node{}, nil
		}
		return content.Text(labels[len(labels)-1]), nil
	}
	return rendered(
		mux,
		app,
		"hover",
		cascader.Props[string]{Options: locations(), ExpandTrigger: cascader.Hover, DisplayRender: display},
	)
}

// Demo: disabled-option
func DisabledOption() templ.Component {
	opts := locations()
	opts[1].Disabled = true
	return cascader.New[string](cascader.Props[string]{Options: opts})
}

// Demo: change-on-select
func ChangeOnSelect() templ.Component {
	return cascader.New[string](cascader.Props[string]{Options: locations(), ChangeOnSelect: true})
}

// Demo: multiple
func Multiple() templ.Component {
	items := toys()
	items[1].Children[0].Children[0].DisableCheckbox = true
	return cascader.Multiple[string](cascader.MultipleProps[string]{Options: items, Style: width("100%"), MaxTagCount: "responsive"})
}

// Demo: showCheckedStrategy
func ShowCheckedStrategy() templ.Component {
	field := func(strategy cascader.CheckedStrategy) templ.Component {
		return cascader.Multiple[string](cascader.MultipleProps[string]{
			Options:             toys(),
			ShowCheckedStrategy: strategy,
			MaxTagCount:         "responsive",
			DefaultValue:        option.Some([][]string{{"bamboo"}}),
			Style:               width("100%"),
		})
	}
	return column(field(cascader.ShowChild), field(cascader.ShowParent))
}

// Demo: size
func Size() templ.Component {
	return stack(
		cascader.New[string](cascader.Props[string]{Options: locations(), Size: config.Large}),
		cascader.New[string](cascader.Props[string]{Options: locations()}),
		cascader.New[string](cascader.Props[string]{Options: locations(), Size: config.Small}),
	)
}

// Demo: custom-render
func CustomRender(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	display := func(_ context.Context, info cascader.DisplayRenderInfo) (content.Node, error) {
		var labels []string
		if err := info.Labels.Decode(&labels); err != nil {
			return content.Node{}, err
		}
		if len(labels) < 3 {
			return info.Default, nil
		}
		code := map[string]string{"West Lake": "752100", "Zhong Hua Men": "453400"}[labels[2]]
		return content.View(row(
			antgo.Text(strings.Join(labels, " / ")),
			button.New(
				button.Props{Type: button.Link, Size: button.Small, OnClick: event.Do[button.Click](message.Info(labels[2] + " " + code))},
				antgo.Text("("+code+")"),
			),
		)), nil
	}
	item := func(_ context.Context, info cascader.OptionRenderInfo) (content.Node, error) {
		var opt struct {
			Label string `json:"label"`
		}
		if err := info.Option.Decode(&opt); err != nil {
			return content.Node{}, err
		}
		return content.View(row(antgo.Text(opt.Label), smileIcon())), nil
	}
	return rendered(
		mux,
		app,
		"custom",
		cascader.Props[string]{
			Options:       locations(),
			DefaultValue:  option.Some([]string{"zhejiang", "hangzhou", "xihu"}),
			Style:         width("100%"),
			DisplayRender: display,
			OptionRender:  item,
		},
	)
}

// Demo: search
func Search() templ.Component {
	return cascader.New[string](cascader.Props[string]{Options: locations(), ShowSearch: true, Placeholder: "Please select"})
}

// Demo: lazy
func Lazy(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	var load event.Binding[cascader.LoadData]
	field := func(loaded bool) templ.Component {
		items := locations()
		if !loaded {
			for i := range items {
				items[i].Children = nil
				items[i].IsLeaf = option.Some(false)
			}
		}
		return cascader.New[string](cascader.Props[string]{ID: "cascader-lazy-field", Options: items, ChangeOnSelect: true, LoadData: load})
	}
	var err error
	load, err = updateRegion(mux, app, "cascader-lazy", func(cascader.LoadData) templ.Component { return field(true) })
	if err != nil {
		return nil, err
	}
	return antgo.Region("cascader-lazy", field(false)), nil
}

// Demo: fields-name
func FieldsName() templ.Component {
	type location struct {
		Name  string     `json:"name"`
		Code  string     `json:"code"`
		Items []location `json:"items,omitempty"`
	}
	opts := []cascader.Option{
		{Data: location{"Zhejiang", "zhejiang", []location{{"Hangzhou", "hangzhou", []location{{"West Lake", "xihu", nil}}}}}},
		{Data: location{"Jiangsu", "jiangsu", []location{{"Nanjing", "nanjing", []location{{"Zhong Hua Men", "zhonghuamen", nil}}}}}}}
	return cascader.New[string](cascader.Props[string]{
		FieldNames:  cascader.FieldNames{Label: "name", Value: "code", Children: "items"},
		Options:     opts,
		Placeholder: "Please select",
	})
}

// Demo: suffix
func Suffix() templ.Component {
	field := func(p cascader.Props[string]) templ.Component {
		p.Options = locations()
		p.Placeholder = "Please select"
		return cascader.New[string](p)
	}
	return stack(
		field(cascader.Props[string]{Suffix: content.View(smileIcon())}),
		field(cascader.Props[string]{Suffix: content.Text("ab")}),
		field(cascader.Props[string]{ExpandIcon: content.View(smileIcon())}),
		field(cascader.Props[string]{ExpandIcon: content.Text("ab")}),
		field(cascader.Props[string]{Prefix: content.View(smileIcon())}),
	)
}

// Demo: custom-dropdown
func CustomDropdown() templ.Component {
	return cascader.New[string](cascader.Props[string]{Options: locations(), Placeholder: "Please select", PopupRender: func(_ context.Context, info cascader.PopupRenderInfo) (templ.Component, error) {
		return antgo.Group(
			info.Origin,
			divider.New(divider.Props{Style: semantic.Style{"margin": "0"}}),
			element.New("div", element.Props{Style: semantic.Style{"padding": "8px"}}, antgo.Text("The footer is not very short.")),
		), nil
	}})
}

// Demo: placement
func Placement(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	return choose(mux, app, "placement", "topLeft", []string{"topLeft", "topRight", "bottomLeft", "bottomRight"}, func(place string) templ.Component {
		return cascader.New[string](cascader.Props[string]{Placement: place, Placeholder: "Please select", Options: locations()})
	})
}

// Demo: variant
func Variant() templ.Component {
	field := func(v config.Variant) templ.Component {
		return cascader.New[string](cascader.Props[string]{Variant: v, Placeholder: "Please select", Options: locations(), Style: width("100%")})
	}
	return column(field(config.Outlined), field(config.Filled), field(config.Borderless), field(config.Underlined))
}

// Demo: status
func Status() templ.Component {
	return column(
		cascader.New[string](cascader.Props[string]{Status: "error", Placeholder: "Error"}),
		cascader.New[string](cascader.Props[string]{Status: "warning", Placeholder: "Warning"}),
		cascader.Multiple[string](cascader.MultipleProps[string]{Status: "error", Placeholder: "Error multiple"}),
		cascader.Multiple[string](cascader.MultipleProps[string]{Status: "warning", Placeholder: "Warning multiple"}),
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(cascader.Props[string]).Variant == config.Filled {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border": "1px solid #722ed1", "background-color": "#f9f0ff"}}}
		}
		return semantic.Slots{}
	}
	return column(
		cascader.New[string](cascader.Props[string]{
			Options:     locations(),
			Placeholder: "Object styles",
			Prefix:      content.Text("✅"),
			Styles:      semantic.Styles{"root": {"border-radius": "8px", "border-color": "#1677ff"}},
		}),
		cascader.New[string](cascader.Props[string]{
			Options:         locations(),
			Placeholder:     "Function styles",
			Prefix:          content.Text("✅"),
			Variant:         config.Filled,
			ResolveSemantic: resolve,
		}),
	)
}

// Demo: panel
func Panel() templ.Component {
	disabled := state.New("cascader-panel-disabled", false)
	return stack(
		checkbox.New(checkbox.Props{Bind: state.Bind(disabled)}, antgo.Text("Disabled")),
		cascader.Panel[string](cascader.PanelProps[string]{Options: locations(), DisabledWhen: state.Truth(disabled)}),
		cascader.MultiplePanel[string](cascader.MultiplePanelProps[string]{Options: locations(), DisabledWhen: state.Truth(disabled)}),
		cascader.Panel[string](cascader.PanelProps[string]{}),
	)
}

func smileIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 9v.6m7-.6v.6M8 14q4 5 8 0"/></svg></span>`)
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

func choose(mux *http.ServeMux, app *antgo.App, name, current string, labels []string, render func(string) templ.Component) (templ.Component, error) {
	id := "showcase-cascader-" + name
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
