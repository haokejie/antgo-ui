package sliderdemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"slices"
)

func marks() []slider.Mark {
	return []slider.Mark{
		{Value: 0, Label: content.Text("0°C")},
		{Value: 26, Label: content.Text("26°C")},
		{Value: 37, Label: content.Text("37°C")},
		{
			Value: 100,
			Label: content.View(element.New("strong", element.Props{}, antgo.Text("100°C"))),
			Style: semantic.Style{"color": "#f50"},
		},
	}
}

// Demo: basic
func Basic() templ.Component {
	disabled := state.New("slider-disabled-example", false)
	return column(
		slider.New(slider.Props[float64]{DefaultValue: option.Some(30.0), DisabledWhen: state.Truth(disabled)}),
		slider.New(slider.Props[[]float64]{DefaultValue: option.Some([]float64{20, 50}), Range: true, DisabledWhen: state.Truth(disabled)}),
		row(antgo.Text("Disabled:"), switcher.New(switcher.Props{Size: switcher.Small, Bind: state.Bind(disabled)})),
	)
}

// Demo: input-number
func InputNumber(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	var items []templ.Component
	for _, scale := range []struct {
		name           string
		min, max, step float64
	}{{"integer", 1, 20, 1}, {"decimal", 0, 1, .01}} {
		amount := state.New("slider-"+scale.name, scale.min)
		number := state.New("number-"+scale.name, ptr(scale.min))
		slide, err := event.NewEndpoint[slider.Change[float64]]("/actions/slide-"+scale.name, func(_ context.Context, e slider.Change[float64]) (event.Result, error) {
			return event.Result{Commands: []event.Command{event.Send(state.Set(number, &e.Value))}}, nil
		})
		if err != nil {
			return nil, err
		}
		edit, err := event.NewEndpoint[inputnumber.Change[*float64]]("/actions/number-"+scale.name, func(_ context.Context, e inputnumber.Change[*float64]) (event.Result, error) {
			if e.Value == nil {
				return event.Result{}, nil
			}
			return event.Result{Commands: []event.Command{event.Send(state.Set(amount, *e.Value))}}, nil
		})
		if err != nil {
			return nil, err
		}
		mux.Handle(slide.Path(), app.EventHandler(slide))
		mux.Handle(edit.Path(), app.EventHandler(edit))
		items = append(
			items,
			row(
				slider.New(slider.Props[float64]{
					Min:      option.Some(scale.min),
					Max:      option.Some(scale.max),
					Step:     option.Some(scale.step),
					Bind:     state.Bind(amount),
					Style:    semantic.Style{"flex": "1"},
					OnChange: slide.Binding(),
				}),
				inputnumber.New(inputnumber.Props[*float64]{Min: scale.min, Max: scale.max, Step: scale.step, Bind: state.Bind(number), OnChange: edit.Binding()}),
			),
		)
	}
	return column(items...), nil
}

// Demo: icon-slider
func IconSlider() templ.Component {
	return row(
		frownIcon(),
		slider.New(slider.Props[float64]{Min: option.Some(0.0), Max: option.Some(20.0), Style: semantic.Style{"flex": "1"}}),
		smileIcon(),
	)
}

// Demo: tip-formatter
func TipFormatter() templ.Component {
	percent := expr.Call("concat", expr.String(expr.Value()), expr.Literal("%"))
	return column(
		slider.New(slider.Props[float64]{Tooltip: &slider.TooltipConfig{Formatter: option.Some(percent)}}),
		slider.New(slider.Props[float64]{Tooltip: &slider.TooltipConfig{Formatter: option.Null[expr.Expression]()}}),
	)
}

// Demo: event
func Event(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	change, err := updateRegion(mux, app, "slider-change", func(e slider.Change[float64]) templ.Component {
		return antgo.Text(fmt.Sprintf("onChange: %g", e.Value))
	})
	if err != nil {
		return nil, err
	}
	complete, err := updateRegion(mux, app, "slider-complete", func(e slider.Change[[]float64]) templ.Component {
		return antgo.Text(fmt.Sprintf("onChangeComplete: %v", e.Value))
	})
	if err != nil {
		return nil, err
	}
	return column(
		slider.New(slider.Props[float64]{DefaultValue: option.Some(30.0), OnChange: change}),
		antgo.Region("slider-change"),
		slider.New(slider.Props[[]float64]{Range: true, Step: option.Some(10.0), DefaultValue: option.Some([]float64{20, 50}), OnChangeComplete: complete}),
		antgo.Region("slider-complete"),
	), nil
}

// Demo: mark
func Mark() templ.Component {
	style := semantic.Style{"margin-bottom": "48px"}
	field := func(step option.Value[float64], included bool) templ.Component {
		return slider.New(slider.Props[float64]{Marks: marks(), DefaultValue: option.Some(37.0), Step: step, Included: option.Some(included), Style: style})
	}
	return column(
		antgo.Text("included=true"),
		field(option.Some(1.0), true),
		slider.New(slider.Props[[]float64]{Range: true, Marks: marks(), DefaultValue: option.Some([]float64{26, 37}), Style: style}),
		antgo.Text("included=false"),
		field(option.Some(1.0), false),
		field(option.Some(10.0), true),
		antgo.Text("step=null"),
		field(option.Null[float64](), true),
	)
}

// Demo: vertical
func Vertical() templ.Component {
	style := semantic.Style{"height": "300px", "margin-inline": "32px"}
	return row(
		slider.New(slider.Props[float64]{Orientation: slider.Vertical, DefaultValue: option.Some(30.0), Style: style}),
		slider.New(slider.Props[[]float64]{
			Orientation:  slider.Vertical,
			Range:        true,
			Step:         option.Some(10.0),
			DefaultValue: option.Some([]float64{20, 50}),
			Style:        style,
		}),
		slider.New(slider.Props[[]float64]{
			Orientation:  slider.Vertical,
			Range:        true,
			DefaultValue: option.Some([]float64{26, 37}),
			Marks:        marks(),
			Style:        style,
		}),
	)
}

// Demo: show-tooltip
func ShowTooltip() templ.Component {
	return slider.New(slider.Props[float64]{DefaultValue: option.Some(30.0), Tooltip: &slider.TooltipConfig{Props: tooltip.Props{Open: option.Some(true)}}})
}

// Demo: reverse
func Reverse(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	fields := func(e switcher.Change) templ.Component {
		return column(
			slider.New(slider.Props[float64]{ID: "slider-reverse-single", DefaultValue: option.Some(30.0), Reverse: e.Checked}),
			slider.New(slider.Props[[]float64]{ID: "slider-reverse-multiple", Range: true, DefaultValue: option.Some([]float64{20, 50}), Reverse: e.Checked}),
		)
	}
	change, err := updateRegion(mux, app, "slider-reverse", fields)
	if err != nil {
		return nil, err
	}
	return column(
		antgo.Region("slider-reverse", fields(switcher.Change{Checked: true})),
		row(
			antgo.Text("Reversed:"),
			switcher.New(switcher.Props{Size: switcher.Small, DefaultChecked: option.Some(true), OnChange: change}),
		),
	), nil
}

// Demo: draggableTrack
func DraggableTrack() templ.Component {
	return slider.New(slider.Props[[]float64]{Range: slider.RangeConfig{DraggableTrack: true}, DefaultValue: option.Some([]float64{20, 50})})
}

// Demo: multiple
func Multiple() templ.Component {
	return slider.New(slider.Props[[]float64]{
		Range:        true,
		DefaultValue: option.Some([]float64{0, 10, 20}),
		TrackStyle: []semantic.Style{
			{"background": "linear-gradient(to right,#87d068,#ffccc7)"},
			{"background": "linear-gradient(to right,#ffccc7,#87d068)"},
		},
	})
}

// Demo: editable
func Editable() templ.Component {
	return slider.New(slider.Props[[]float64]{
		Range: slider.RangeConfig{Editable: true, MinCount: option.Some(1.0), MaxCount: option.Some(5.0)},
		Bind:  state.Bind(state.New("slider-editable", []float64{20, 80})),
	})
}

// Demo: disabled-handle
func DisabledHandle(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	field := func(e checkbox.GroupChange[int]) templ.Component {
		disabled := []bool{slices.Contains(e.Values, 0), slices.Contains(e.Values, 1), slices.Contains(e.Values, 2)}
		return slider.New(slider.Props[[]float64]{ID: "slider-handles-field", Range: true, Disabled: disabled, DefaultValue: option.Some([]float64{20, 50, 80})})
	}
	change, err := updateRegion(mux, app, "slider-handles", field)
	if err != nil {
		return nil, err
	}
	var options []checkbox.GroupOption[int]
	for i := range 3 {
		options = append(options, checkbox.GroupOption[int]{Value: i, Label: antgo.Text(fmt.Sprintf("Disabled Handle %d", i+1))})
	}
	return column(
		antgo.Region("slider-handles", field(checkbox.GroupChange[int]{})),
		checkbox.Group(checkbox.GroupProps[int]{Options: options, OnChange: change}),
	), nil
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if info.Props.(slider.Props[float64]).Orientation == slider.Vertical {
			return semantic.Slots{Styles: semantic.Styles{"track": {"background-color": "#722ed1"}}}
		}
		return semantic.Slots{}
	}
	return column(
		slider.New(slider.Props[float64]{
			DefaultValue: option.Some(30.0),
			Style:        width("300px"),
			Styles:       semantic.Styles{"track": {"background-color": "#1677ff"}, "rail": {"background-color": "#d6e4ff"}},
		}),
		slider.New(slider.Props[float64]{
			DefaultValue:    option.Some(30.0),
			Orientation:     slider.Vertical,
			Style:           semantic.Style{"height": "160px"},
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
