package griddemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/tag"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"net/http"
	"slices"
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
func UseBreakpoint(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "grid-active-screens"
	changed, err := update(
		mux,
		app,
		id,
		id,
		func(screens grid.Screens) templ.Component {
			var tags []templ.Component
			for _, size := range []grid.Breakpoint{grid.XS, grid.SM, grid.MD, grid.LG, grid.XL, grid.XXL, grid.XXXL} {
				if screens[size] {
					tags = append(tags, tag.New(tag.Props{Color: option.Some("blue")}, antgo.Text(string(size))))
				}
			}
			return antgo.Group(tags...)
		},
	)
	if err != nil {
		return nil, err
	}
	return antgo.Group(grid.Observe(grid.ObserveProps{OnChange: changed}), antgo.Text("Current break point: "), antgo.Region(id)), nil
}

// Demo: playground
func Playground(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	marked := func(values ...float64) templ.Component {
		var marks []slider.Mark
		for _, v := range values {
			marks = append(marks, slider.Mark{Value: v, Label: content.Text(fmt.Sprint(v))})
		}
		return slider.New(slider.Props[float64]{
			Min:   option.Some(values[0]),
			Max:   option.Some(values[len(values)-1]),
			Step:  option.Null[float64](),
			Marks: marks,
		})
	}

	type options struct {
		Horizontal float64 `json:"horizontal"`
		Vertical   float64 `json:"vertical"`
		Count      float64 `json:"count"`
	}
	const id = "grid-playground"
	initial := options{Horizontal: 16, Vertical: 16, Count: 4}
	preview := func(v options) templ.Component {
		n := int(v.Count)
		if !slices.Contains([]int{2, 3, 4, 6, 8, 12}, n) {
			return antgo.Text("Unsupported column count")
		}
		var cols []templ.Component
		for range n * 2 {
			cols = append(cols, cell(0, grid.ColProps{Span: 24 / n}, "Column", 120))
		}
		return antgo.Group(
			grid.Row(grid.RowProps{Gutter: []any{v.Horizontal, v.Vertical}}, cols...),
			element.New(
				"code",
				element.Props{},
				antgo.Text(fmt.Sprintf("Gutter: [%g, %g] · Span: %d", v.Horizontal, v.Vertical, 24/n)),
			),
		)
	}
	change, err := event.NewEndpoint[form.ValuesChange](
		"/actions/showcase/"+id,
		func(_ context.Context, e form.ValuesChange) (event.Result, error) {
			var values options
			if err := e.AllValues.Decode(&values); err != nil {
				return event.Result{}, err
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, preview(values))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return antgo.Group(
		form.New(
			form.Props[options]{
				Layout:         "vertical",
				Ref:            form.NewRef(id+"-controls", option.Some(initial)),
				OnValuesChange: change.Binding(),
			},
			form.Item(form.ItemProps{Name: form.Path("horizontal"), Label: "Horizontal Gutter (px)"}, marked(8, 16, 24, 32, 40, 48)),
			form.Item(form.ItemProps{Name: form.Path("vertical"), Label: "Vertical Gutter (px)"}, marked(8, 16, 24, 32, 40, 48)),
			form.Item(form.ItemProps{Name: form.Path("count"), Label: "Column Count"}, marked(2, 3, 4, 6, 8, 12)),
		),
		antgo.Region(id, preview(initial)),
	), nil
}

func update[E any](mux *http.ServeMux, app *antgo.App, path, id string, render func(E) templ.Component) (event.Binding[E], error) {
	endpoint, err := event.NewEndpoint[E](
		"/actions/showcase/"+path,
		func(_ context.Context, e E) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(e))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return event.Binding[E]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}
