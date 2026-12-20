package griddemo

import (
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

func cell(i int, p grid.ColProps, text string, height int) templ.Component {
	color := []string{"#1677ff", "#1677ffbf"}[i%2]
	return grid.Col(
		p,
		element.New(
			"div",
			element.Props{Style: semantic.Style{
				"min-height":    fmt.Sprintf("%dpx", height),
				"background":    color,
				"color":         "white",
				"display":       "grid",
				"place-items":   "center",
				"text-align":    "center",
				"overflow-wrap": "anywhere",
			}},
			antgo.Text(text),
		),
	)
}

// Demo: basic
func Basic() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small"},
		grid.Row(grid.RowProps{},
			cell(0, grid.ColProps{Span: 24}, "col", 40),
		),
		grid.Row(grid.RowProps{},
			cell(0, grid.ColProps{Span: 12}, "col-12", 40),
			cell(1, grid.ColProps{Span: 12}, "col-12", 40),
		),
		grid.Row(
			grid.RowProps{},
			cell(0, grid.ColProps{Span: 8}, "col-8", 40),
			cell(1, grid.ColProps{Span: 8}, "col-8", 40),
			cell(2, grid.ColProps{Span: 8}, "col-8", 40),
		),
		grid.Row(
			grid.RowProps{},
			cell(0, grid.ColProps{Span: 6}, "col-6", 40),
			cell(1, grid.ColProps{Span: 6}, "col-6", 40),
			cell(2, grid.ColProps{Span: 6}, "col-6", 40),
			cell(3, grid.ColProps{Span: 6}, "col-6", 40),
		),
	)
}

// Demo: offset
func Offset() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small"},
		grid.Row(grid.RowProps{},
			cell(0, grid.ColProps{Span: 8}, "col-8", 40),
			cell(1, grid.ColProps{Span: 8, Offset: 8}, "col-8", 40),
		),
		grid.Row(
			grid.RowProps{},
			cell(0, grid.ColProps{Span: 6, Offset: 6}, "col-6 col-offset-6", 40),
			cell(1, grid.ColProps{Span: 6, Offset: 6}, "col-6 col-offset-6", 40),
		),
		grid.Row(grid.RowProps{},
			cell(0, grid.ColProps{Span: 12, Offset: 6}, "col-12 col-offset-6", 40),
		),
	)
}

// Demo: sort
func Sort() templ.Component {
	return grid.Row(
		grid.RowProps{},
		cell(0, grid.ColProps{Span: 18, Push: 6}, "col-18 col-push-6", 40),
		cell(1, grid.ColProps{Span: 6, Pull: 18}, "col-6 col-pull-18", 40),
	)
}

// Demo: flex
func Flex() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small"},
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("sub-element align left")),
		grid.Row(
			grid.RowProps{Justify: "start", Style: semantic.Style{"background": "rgba(128,128,128,0.08)"}},
			cell(0, grid.ColProps{Span: 4}, "col-4", 40),
			cell(1, grid.ColProps{Span: 4}, "col-4", 40),
			cell(2, grid.ColProps{Span: 4}, "col-4", 40),
			cell(3, grid.ColProps{Span: 4}, "col-4", 40),
		),
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("sub-element align center")),
		grid.Row(
			grid.RowProps{Justify: "center", Style: semantic.Style{"background": "rgba(128,128,128,0.08)"}},
			cell(0, grid.ColProps{Span: 4}, "col-4", 40),
			cell(1, grid.ColProps{Span: 4}, "col-4", 40),
			cell(2, grid.ColProps{Span: 4}, "col-4", 40),
			cell(3, grid.ColProps{Span: 4}, "col-4", 40),
		),
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("sub-element align right")),
		grid.Row(
			grid.RowProps{Justify: "end", Style: semantic.Style{"background": "rgba(128,128,128,0.08)"}},
			cell(0, grid.ColProps{Span: 4}, "col-4", 40),
			cell(1, grid.ColProps{Span: 4}, "col-4", 40),
			cell(2, grid.ColProps{Span: 4}, "col-4", 40),
			cell(3, grid.ColProps{Span: 4}, "col-4", 40),
		),
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("sub-element monospaced arrangement")),
		grid.Row(
			grid.RowProps{Justify: "space-between", Style: semantic.Style{"background": "rgba(128,128,128,0.08)"}},
			cell(0, grid.ColProps{Span: 4}, "col-4", 40),
			cell(1, grid.ColProps{Span: 4}, "col-4", 40),
			cell(2, grid.ColProps{Span: 4}, "col-4", 40),
			cell(3, grid.ColProps{Span: 4}, "col-4", 40),
		),
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("sub-element align full")),
		grid.Row(
			grid.RowProps{Justify: "space-around", Style: semantic.Style{"background": "rgba(128,128,128,0.08)"}},
			cell(0, grid.ColProps{Span: 4}, "col-4", 40),
			cell(1, grid.ColProps{Span: 4}, "col-4", 40),
			cell(2, grid.ColProps{Span: 4}, "col-4", 40),
			cell(3, grid.ColProps{Span: 4}, "col-4", 40),
		),
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("sub-element align evenly")),
		grid.Row(
			grid.RowProps{Justify: "space-evenly", Style: semantic.Style{"background": "rgba(128,128,128,0.08)"}},
			cell(0, grid.ColProps{Span: 4}, "col-4", 40),
			cell(1, grid.ColProps{Span: 4}, "col-4", 40),
			cell(2, grid.ColProps{Span: 4}, "col-4", 40),
			cell(3, grid.ColProps{Span: 4}, "col-4", 40),
		),
	)
}

// Demo: flex-align
func FlexAlign() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small"},
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("Align Top")),
		grid.Row(
			grid.RowProps{Justify: "center", Align: "top", Style: semantic.Style{"background": "rgba(128,128,128,0.08)"}},
			cell(0, grid.ColProps{Span: 4}, "col-4", 100),
			cell(1, grid.ColProps{Span: 4}, "col-4", 50),
			cell(2, grid.ColProps{Span: 4}, "col-4", 120),
			cell(3, grid.ColProps{Span: 4}, "col-4", 80),
		),
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("Align Middle")),
		grid.Row(
			grid.RowProps{Justify: "space-around", Align: "middle", Style: semantic.Style{"background": "rgba(128,128,128,0.08)"}},
			cell(0, grid.ColProps{Span: 4}, "col-4", 100),
			cell(1, grid.ColProps{Span: 4}, "col-4", 50),
			cell(2, grid.ColProps{Span: 4}, "col-4", 120),
			cell(3, grid.ColProps{Span: 4}, "col-4", 80),
		),
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("Align Bottom")),
		grid.Row(
			grid.RowProps{
				Justify: "space-between",
				Align:   "bottom",
				Style:   semantic.Style{"background": "rgba(128,128,128,0.08)"},
			},
			cell(0, grid.ColProps{Span: 4}, "col-4", 100),
			cell(1, grid.ColProps{Span: 4}, "col-4", 50),
			cell(2, grid.ColProps{Span: 4}, "col-4", 120),
			cell(3, grid.ColProps{Span: 4}, "col-4", 80),
		),
	)
}

// Demo: flex-order
func FlexOrder() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small"},
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("Normal")),
		grid.Row(
			grid.RowProps{Style: semantic.Style{"background": "rgba(128,128,128,0.08)"}},
			cell(0, grid.ColProps{Span: 6, Order: 4}, "1 col-order-4", 40),
			cell(1, grid.ColProps{Span: 6, Order: 3}, "2 col-order-3", 40),
			cell(2, grid.ColProps{Span: 6, Order: 2}, "3 col-order-2", 40),
			cell(3, grid.ColProps{Span: 6, Order: 1}, "4 col-order-1", 40),
		),
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("Responsive")),
		grid.Row(
			grid.RowProps{Style: semantic.Style{"background": "rgba(128,128,128,0.08)"}},
			cell(
				0,
				grid.ColProps{
					Span: 6,
					XS:   grid.ColSize{Order: 1},
					SM:   grid.ColSize{Order: 2},
					MD:   grid.ColSize{Order: 3},
					LG:   grid.ColSize{Order: 4},
				},
				"1 col-order-responsive",
				40,
			),
			cell(
				1,
				grid.ColProps{
					Span: 6,
					XS:   grid.ColSize{Order: 2},
					SM:   grid.ColSize{Order: 1},
					MD:   grid.ColSize{Order: 4},
					LG:   grid.ColSize{Order: 3},
				},
				"2 col-order-responsive",
				40,
			),
			cell(
				2,
				grid.ColProps{
					Span: 6,
					XS:   grid.ColSize{Order: 3},
					SM:   grid.ColSize{Order: 4},
					MD:   grid.ColSize{Order: 2},
					LG:   grid.ColSize{Order: 1},
				},
				"3 col-order-responsive",
				40,
			),
			cell(
				3,
				grid.ColProps{
					Span: 6,
					XS:   grid.ColSize{Order: 4},
					SM:   grid.ColSize{Order: 3},
					MD:   grid.ColSize{Order: 1},
					LG:   grid.ColSize{Order: 2},
				},
				"4 col-order-responsive",
				40,
			),
		),
	)
}

// Demo: flex-stretch
func FlexStretch() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small"},
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("Percentage columns")),
		grid.Row(grid.RowProps{},
			cell(0, grid.ColProps{Flex: 2}, "2 / 5", 40),
			cell(1, grid.ColProps{Flex: 3}, "3 / 5", 40),
		),
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("Fill rest")),
		grid.Row(grid.RowProps{},
			cell(0, grid.ColProps{Flex: "100px"}, "100px", 40),
			cell(1, grid.ColProps{Flex: "auto"}, "Fill Rest", 40),
		),
		divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text("Raw flex style")),
		grid.Row(grid.RowProps{},
			cell(0, grid.ColProps{Flex: "1 1 200px"}, "1 1 200px", 40),
			cell(1, grid.ColProps{Flex: "0 1 300px"}, "0 1 300px", 40),
		),
		grid.Row(
			grid.RowProps{Wrap: option.Some(false)},
			cell(0, grid.ColProps{Flex: "none"}, "none", 40),
			cell(1, grid.ColProps{Flex: "auto"}, "auto with no-wrap", 40),
		),
	)
}

// Demo: responsive
func Responsive() templ.Component {
	return grid.Row(
		grid.RowProps{},
		cell(0, grid.ColProps{XS: 2, SM: 4, MD: 6, LG: 8, XL: 10}, "Col", 40),
		cell(1, grid.ColProps{XS: 20, SM: 16, MD: 12, LG: 8, XL: 4}, "Col", 40),
		cell(2, grid.ColProps{XS: 2, SM: 4, MD: 6, LG: 8, XL: 10}, "Col", 40),
	)
}

// Demo: responsive-more
func ResponsiveMore() templ.Component {
	return grid.Row(
		grid.RowProps{},
		cell(0, grid.ColProps{XS: grid.ColSize{Span: 5, Offset: 1}, LG: grid.ColSize{Span: 6, Offset: 2}}, "Col", 40),
		cell(1, grid.ColProps{XS: grid.ColSize{Span: 11, Offset: 1}, LG: grid.ColSize{Span: 6, Offset: 2}}, "Col", 40),
		cell(2, grid.ColProps{XS: grid.ColSize{Span: 5, Offset: 1}, LG: grid.ColSize{Span: 6, Offset: 2}}, "Col", 40),
	)
}

// Demo: gutter
func Gutter() templ.Component {
	row := func(label string, gutter any, count int) templ.Component {
		var cols []templ.Component
		for i := range count {
			cols = append(cols, cell(i, grid.ColProps{Span: 6}, "col-6", 40))
		}
		return antgo.Group(
			divider.New(divider.Props{TitlePlacement: divider.Start}, antgo.Text(label)),
			grid.Row(grid.RowProps{Gutter: gutter}, cols...),
		)
	}
	return antgo.Group(
		row("Horizontal", 16, 4),
		row("Responsive", grid.Responsive[int]{grid.XS: 8, grid.SM: 16, grid.MD: 24, grid.LG: 32}, 4),
		row("Vertical", []any{16, 24}, 8),
		row("Gutter(string)", "2rem", 4),
	)
}

// Demo: responsive-flex
func ResponsiveFlex() templ.Component {
	var cols []templ.Component
	for i := range 10 {
		cols = append(
			cols,
			cell(
				i,
				grid.ColProps{
					XS: grid.ColSize{Flex: "100%"},
					SM: grid.ColSize{Flex: "50%"},
					MD: grid.ColSize{Flex: "40%"},
					LG: grid.ColSize{Flex: "20%"},
					XL: grid.ColSize{Flex: "10%"},
				},
				"Col",
				40,
			),
		)
	}
	return grid.Row(grid.RowProps{}, cols...)
}

// Demo: useBreakpoint
func UseBreakpoint() templ.Component {
	var tags []templ.Component
	var changes []event.Action
	for _, size := range []grid.Breakpoint{grid.XS, grid.SM, grid.MD, grid.LG, grid.XL, grid.XXL, grid.XXXL} {
		shown := state.New("grid-breakpoint-"+string(size), false)
		match := expr.Get(expr.Values(), expr.Literal(string(size)))
		changes = append(changes, state.Update(shown, expr.Call("coalesce", match, expr.Literal(false))))
		tags = append(tags, antgo.ShowWhen(state.Truth(shown), tag.New(tag.Props{Color: option.Some("blue")}, antgo.Text(string(size)))))
	}
	return antgo.Group(grid.Observe(grid.ObserveProps{OnChange: event.Do[grid.Screens](changes...)}), antgo.Text("Current break point: "), antgo.Group(tags...))
}

// Demo: playground
func Playground() templ.Component {
	marked := func(label string, initial float64, values ...float64) templ.Component {
		var marks []slider.Mark
		for _, v := range values {
			marks = append(marks, slider.Mark{Value: v, Label: content.Text(fmt.Sprint(v))})
		}
		return antgo.Group(antgo.Text(label), slider.New(slider.Props[float64]{
			AriaLabelForHandle: label, DefaultValue: option.Some(initial),
			Min: option.Some(values[0]), Max: option.Some(values[len(values)-1]), Step: option.Null[float64](), Marks: marks,
		}))
	}
	// 保留最多两行的列节点，滑动时仅调整间距和宽度。
	var cols []templ.Component
	for i := range 24 {
		cols = append(cols, cell(0, grid.ColProps{Flex: "0 0 var(--demo-column-width, 25%)", Attrs: templ.Attributes{"hidden": i >= 8}}, "Column", 120))
	}
	return element.New("div", element.Props{ID: "grid-playground"},
		marked("Horizontal Gutter (px)", 16, 8, 16, 24, 32, 40, 48),
		marked("Vertical Gutter (px)", 16, 8, 16, 24, 32, 40, 48),
		marked("Column Count", 4, 2, 3, 4, 6, 8, 12),
		grid.Row(grid.RowProps{Class: "demo-grid-playground-row", Gutter: []any{"var(--demo-gutter-x, 16px)", "var(--demo-gutter-y, 16px)"}}, cols...),
		element.New("code", element.Props{}, antgo.Text("Gutter: [16, 16] · Span: 6")))
}
