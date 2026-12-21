package stepsdemo

import (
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
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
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
		{Title: content.Text("Login"), Status: "finish", Icon: content.View(icons.UserOutlined())},
		{Title: content.Text("Verification"), Status: "finish", Icon: content.View(icons.SolutionOutlined())},
		{Title: content.Text("Pay"), Status: "process", Icon: content.View(icons.LoadingOutlined())},
		{Title: content.Text("Done"), Status: "wait", Icon: content.View(icons.SmileOutlined())},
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
func MaxCount() templ.Component {
	count := state.New("steps-total", 7.0)
	current := state.New("steps-index", 3.0)
	items := make([]steps.Item, 7)
	var atEnd []state.Condition
	for i := range items {
		items[i].Title = content.Text(fmt.Sprintf("Step %d", i+1))
		if i >= 2 {
			atEnd = append(atEnd, state.All(state.Is(count, float64(i+1)), state.Is(current, float64(i))))
		}
	}
	arrow := func(label string, glyph templ.Component, offset float64, disabled state.Condition) templ.Component {
		move := state.Update(current, expr.Call("add", expr.Value(), expr.Literal(offset)))
		return button.New(button.Props{DisabledWhen: disabled, OnClick: event.Do[button.Click](move), Attrs: templ.Attributes{"aria-label": label}}, glyph)
	}
	value := expr.Get(expr.Values(), expr.Literal("value"))
	valid := expr.Call("includes", expr.Literal([]int{3, 4, 5, 6, 7}), value)
	center := expr.Call("floor", expr.Call("divide", expr.Call("subtract", value, expr.Literal(1)), expr.Literal(2)))
	change := event.Do[inputnumber.Change[*float64]](state.Update(count, expr.If(valid, value, expr.Value())), state.Update(current, expr.If(valid, center, expr.Value())))
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "middle"},
		typography.Title(typography.TitleProps{Level: option.Some(5.0)}, antgo.Text("Number of Steps")),
		steps.New(steps.Props{ID: "steps-count", Bind: state.Bind(current), BindItemCount: state.Bind(count), MaxCount: option.Some(5.0), Items: items}),
		flex.New(flex.Props{Align: "center", Justify: "center", Gap: "small"},
			arrow("Previous", icons.LeftOutlined(), -1, state.Is(current, 0.0)),
			inputnumber.New(inputnumber.Props[*float64]{Attrs: templ.Attributes{"aria-label": "Number of Steps"}, Min: 3, Max: 7, Mode: "spinner", Precision: option.Some(0.0), DefaultValue: option.Some(new(7.0)), OnChange: change, Style: semantic.Style{"width": "120px"}}),
			arrow("Next", icons.RightOutlined(), 1, state.Any(atEnd...))))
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
