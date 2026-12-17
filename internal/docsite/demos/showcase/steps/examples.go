package stepsdemo

import (
	"context"
	"errors"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/inputnumber"
	"github.com/haokejie/antgo-ui/components/steps"
	"github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
)

func stages() []steps.Item {
	var items []steps.Item
	for _, title := range []string{"Finished", "In Progress", "Waiting"} {
		items = append(items, steps.Item{Title: content.Text(title), Content: content.Text("This is a content.")})
	}
	return items
}

func numbered(count int) []steps.Item {
	var items []steps.Item
	for i := range count {
		label := fmt.Sprintf("Step %d", i+1)
		items = append(items, steps.Item{Title: content.Text(label), Content: content.Text("This is " + label)})
	}
	return items
}

func examples(ps ...steps.Props) templ.Component {
	var rows []templ.Component
	for _, p := range ps {
		if p.Items == nil {
			p.Items = stages()
		}
		if !p.Bind.IsSet() && !p.Current.IsSet() {
			p.Current = option.Some(1.0)
		}
		rows = append(rows, steps.New(p))
	}
	return flex.New(flex.Props{Gap: "large", Orientation: flex.Vertical}, rows...)
}

// Demo: simple
func Simple() templ.Component {
	return examples(
		steps.Props{},
		steps.Props{Variant: "outlined"},
		steps.Props{Size: "small"},
		steps.Props{Size: "small", Variant: "outlined"},
	)
}

// Demo: error
func Error() templ.Component {
	return examples(steps.Props{Status: "error"})
}

// Demo: vertical
func Vertical() templ.Component {
	return flex.New(
		flex.Props{Gap: "large", Wrap: true},
		steps.New(steps.Props{Orientation: "vertical", Current: option.Some(1.0), Items: stages()}),
		steps.New(steps.Props{Orientation: "vertical", Size: "small", Current: option.Some(1.0), Items: stages()}),
	)
}

// Demo: clickable
func Clickable() templ.Component {
	current := state.New("steps-clickable", 0.0)
	items := numbered(3)
	for i := range items {
		items[i].Content = content.Text("This is a content.")
	}
	return antgo.Group(steps.New(steps.Props{Bind: state.Bind(current), Items: items}),
		divider.New(divider.Props{}),
		steps.New(steps.Props{Bind: state.Bind(current), Orientation: "vertical", Items: items}))
}

// Demo: panel
func Panel() templ.Component {
	current := state.New("steps-panel", 0.0)
	items := numbered(3)
	items[0].SubTitle = content.Text("00:00")
	items[1].Status = "error"
	return examples(
		steps.Props{Type: "panel", Items: items, Bind: state.Bind(current)},
		steps.Props{Type: "panel", Items: items, Bind: state.Bind(current), Size: "small", Variant: "outlined"},
	)
}

// Demo: icon
func Icon() templ.Component {
	return steps.New(steps.Props{Items: []steps.Item{
		{Title: content.Text("Login"), Status: "finish", Icon: content.Text("♙")},
		{Title: content.Text("Verification"), Status: "finish", Icon: content.Text("▤")},
		{Title: content.Text("Pay"), Status: "process", Icon: content.Text("◴")},
		{Title: content.Text("Done"), Status: "wait", Icon: content.Text("☺")},
	}})
}

// Demo: title-placement
func TitlePlacement() templ.Component {
	return examples(
		steps.Props{TitlePlacement: "vertical", Ellipsis: true},
		steps.Props{TitlePlacement: "vertical", Percent: option.Some(60.0)},
		steps.Props{TitlePlacement: "vertical", Percent: option.Some(80.0), Size: "small"},
	)
}

// Demo: max-count
func MaxCount(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "steps-count"
	current := state.New("steps-index", 3.0)
	controls := map[int]func(int) []templ.Component{}
	nav := func(count, index int) []event.Fragment {
		arrows := controls[count](index)
		return []event.Fragment{event.Replace(id+"Previous", arrows[0]), event.Replace(id+"Next", arrows[1])}
	}
	panels := map[int]templ.Component{}
	for count := 3; count <= 7; count++ {
		actions := make([]event.Binding[button.Click], count)
		controls[count] = func(index int) []templ.Component {
			arrow := func(label, glyph string, target int) templ.Component {
				disabled := target < 0 || target >= count
				var click event.Binding[button.Click]
				if !disabled {
					click = actions[target]
				}
				return button.New(button.Props{
					Disabled: option.Some(disabled), OnClick: click, Attrs: templ.Attributes{"aria-label": label},
				}, antgo.Text(glyph))
			}
			return []templ.Component{arrow("Previous", "‹", index-1), arrow("Next", "›", index+1)}
		}
		for index := range count {
			endpoint, err := event.NewEndpoint[button.Click](fmt.Sprintf("/actions/showcase/steps-%d-%d", count, index),
				func(context.Context, button.Click) (event.Result, error) {
					return event.Result{Commands: []event.Command{event.Send(state.Set(current, float64(index)))}, Fragments: nav(count, index)}, nil
				}, event.WithRegions(id+"Previous", id+"Next"))
			if err != nil {
				return nil, err
			}
			mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
			actions[index] = endpoint.Binding()
		}
		change, err := event.NewEndpoint[float64](fmt.Sprintf("/actions/showcase/steps-pick-%d", count),
			func(_ context.Context, index float64) (event.Result, error) {
				if index < 0 || index >= float64(count) || float64(int(index)) != index {
					return event.Result{}, errors.New("invalid step")
				}
				return event.Result{Fragments: nav(count, int(index))}, nil
			}, event.WithRegions(id+"Previous", id+"Next"))
		if err != nil {
			return nil, err
		}
		mux.Handle(change.Path(), app.EventHandler(change))
		items := make([]steps.Item, count)
		for i := range items {
			items[i].Title = content.Text(fmt.Sprintf("Step %d", i+1))
		}
		panels[count] = steps.New(steps.Props{Bind: state.Bind(current), MaxCount: option.Some(5.0), Items: items, OnChange: change.Binding()})
	}
	countChanged, err := event.NewEndpoint[inputnumber.Change[*float64]]("/actions/showcase/steps-count",
		func(_ context.Context, e inputnumber.Change[*float64]) (event.Result, error) {
			if e.Value == nil {
				return event.Result{}, nil
			}
			count := int(*e.Value)
			if count < 3 || count > 7 || *e.Value != float64(count) {
				return event.Result{}, errors.New("step count must be an integer between 3 and 7")
			}
			index := (count - 1) / 2
			return event.Result{
				Commands:  []event.Command{event.Send(state.Set(current, float64(index)))},
				Fragments: append(nav(count, index), event.Replace(id, panels[count])),
			}, nil
		}, event.WithRegions(id, id+"Previous", id+"Next"))
	if err != nil {
		return nil, err
	}
	mux.Handle(countChanged.Path(), app.EventHandler(countChanged))
	initial := 7.0
	initialControls := controls[7](3)
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "middle"},
		typography.Title(typography.TitleProps{Level: option.Some(5.0)}, antgo.Text("Number of Steps")),
		antgo.Region(id, panels[7]),
		flex.New(flex.Props{Align: "center", Justify: "center", Gap: "small"},
			antgo.Region(id+"Previous", initialControls[0]),
			inputnumber.New(inputnumber.Props[*float64]{
				Attrs: templ.Attributes{"aria-label": "Number of Steps"}, Min: 3, Max: 7, Mode: "spinner", DefaultValue: option.Some(&initial),
				OnChange: countChanged.Binding(), Style: semantic.Style{"width": "120px"},
			}),
			antgo.Region(id+"Next", initialControls[1]),
		)), nil
}

// Demo: progress-dot
func ProgressDot() templ.Component {
	return examples(
		steps.Props{Type: "dot"},
		steps.Props{Type: "dot", Variant: "outlined"},
		steps.Props{Type: "dot", Orientation: "vertical"},
		steps.Props{Type: "dot", Variant: "outlined", Orientation: "vertical"},
	)
}

// Demo: nav
func Nav() templ.Component {
	current := state.New("steps-navigation", 1.0)
	items := numbered(3)
	items[0].SubTitle = content.Text("00:00")
	return examples(
		steps.Props{Type: "navigation", Size: "small", Bind: state.Bind(current), Items: items},
		steps.Props{Type: "navigation", Bind: state.Bind(current), Items: numbered(3)},
		steps.Props{
			Type: "navigation",
			Size: "small",
			Bind: state.Bind(current),
			Items: []steps.Item{
				{Title: content.Text("finish 1"), Status: "finish"},
				{Title: content.Text("finish 2"), Status: "finish"},
				{Title: content.Text("current process"), Status: "process"},
				{Title: content.Text("wait"), Status: "wait", Disabled: true},
			},
		},
	)
}

// Demo: inline
func Inline() templ.Component {
	var rows []templ.Component
	for i, current := range []float64{0, 1, 2, 1} {
		p := steps.Props{Type: "inline", Items: numbered(3), Current: option.Some(current)}
		if i == 1 {
			p.Status = "error"
		}
		rows = append(
			rows,
			flex.New(
				flex.Props{Orientation: flex.Vertical, Gap: "small"},
				antgo.Text(fmt.Sprintf("Ant Design Title %d", i+1)),
				steps.New(p),
			),
		)
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium"}, rows...)
}

// Demo: inline-variant
func InlineVariant() templ.Component {
	items := numbered(5)
	for i := range items {
		items[i].SubTitle = content.Text("Sub Title")
	}
	return examples(
		steps.Props{Type: "inline", Items: items},
		steps.Props{
			Type:    "inline",
			Items:   items,
			Current: option.Some(4.0),
			Status:  "finish",
			Styles:  semantic.Styles{"itemTitle": {"color": "#1677ff"}},
		},
		steps.Props{Type: "inline", Items: items[2:], Offset: 2},
	)
}

// Demo: style-class
func StyleClass() templ.Component {
	return examples(
		steps.Props{Styles: semantic.Styles{"itemTitle": {"font-weight": "600", "color": "#1677ff"}}},
		steps.Props{
			Type: "navigation",
			ResolveSemantic: func(info semantic.Info) semantic.Slots {
				return semantic.Slots{Styles: semantic.Styles{"root": {"border-radius": "8px", "background-color": "rgba(22,119,255,.08)", "padding": "8px"}}}
			},
		},
	)
}
