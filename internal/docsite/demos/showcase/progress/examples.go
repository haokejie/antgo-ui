package progressdemo

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/progress"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strconv"
)

// Demo: line
func Line() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small"},
		progress.New(progress.Props{Percent: option.Some(30.0)}),
		progress.New(progress.Props{Percent: option.Some(50.0), Status: "active"}),
		progress.New(progress.Props{Percent: option.Some(70.0), Status: "exception"}),
		progress.New(progress.Props{Percent: option.Some(100.0)}),
		progress.New(progress.Props{Percent: option.Some(50.0), ShowInfo: option.Some(false)}),
	)
}

// Demo: circle
func Circle() templ.Component {
	return flex.New(
		flex.Props{Wrap: true, Gap: "small", Align: "center"},
		progress.New(progress.Props{Percent: option.Some(75.0), Type: "circle"}),
		progress.New(progress.Props{Percent: option.Some(70.0), Type: "circle", Status: "exception"}),
		progress.New(progress.Props{Percent: option.Some(100.0), Type: "circle"}),
	)
}

// Demo: line-mini
func LineMini() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small", Style: semantic.Style{"width": "180px"}},
		progress.New(progress.Props{Percent: option.Some(30.0), Size: "small"}),
		progress.New(progress.Props{Percent: option.Some(50.0), Size: "small", Status: "active"}),
		progress.New(progress.Props{Percent: option.Some(70.0), Size: "small", Status: "exception"}),
		progress.New(progress.Props{Percent: option.Some(100.0), Size: "small"}),
	)
}

// Demo: circle-mini
func CircleMini() templ.Component {
	return flex.New(
		flex.Props{Wrap: true, Gap: "small", Align: "center"},
		progress.New(progress.Props{Percent: option.Some(30.0), Type: "circle", Size: 80}),
		progress.New(progress.Props{Percent: option.Some(70.0), Type: "circle", Status: "exception", Size: 80}),
		progress.New(progress.Props{Percent: option.Some(100.0), Type: "circle", Size: 80}),
	)
}

// Demo: circle-micro
func CircleMicro() templ.Component {
	return flex.New(
		flex.Props{Wrap: true, Gap: "small", Align: "center"},
		progress.New(progress.Props{
			Percent:     option.Some(60.0),
			StrokeWidth: option.Some(20.0),
			Type:        "circle",
			RailColor:   option.Some("#e6f4ff"),
			Size:        14,
			Format: func(percent, _ float64) content.Node {
				return content.Text(fmt.Sprintf("In progress, %g%% complete", percent))
			},
		}),
		antgo.Text("Code release"),
	)
}

// Demo: format
func Format() templ.Component {
	return flex.New(
		flex.Props{Wrap: true, Gap: "small", Align: "center"},
		progress.New(progress.Props{
			Percent: option.Some(75.0),
			Type:    "circle",
			Format:  func(percent, _ float64) content.Node { return content.Text(fmt.Sprintf("%g Days", percent)) },
		}),
		progress.New(progress.Props{
			Percent: option.Some(100.0),
			Type:    "circle",
			Format:  func(percent, _ float64) content.Node { return content.Text("Done") },
		}),
	)
}

// Demo: segment
func Segment() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small"},
		tooltip.New(
			tooltip.Props{Title: content.Text("3 done / 3 in progress / 4 to do")},
			progress.New(progress.Props{Success: &progress.SuccessOptions{Percent: option.Some(30.0)}, Percent: option.Some(60.0)}),
		),
		flex.New(
			flex.Props{Wrap: true, Gap: "small", Align: "center"},
			tooltip.New(
				tooltip.Props{Title: content.Text("3 done / 3 in progress / 4 to do")},
				progress.New(progress.Props{
					Success: &progress.SuccessOptions{Percent: option.Some(30.0)},
					Percent: option.Some(60.0),
					Type:    "circle",
				}),
			),
			tooltip.New(
				tooltip.Props{Title: content.Text("3 done / 3 in progress / 4 to do")},
				progress.New(progress.Props{
					Success: &progress.SuccessOptions{Percent: option.Some(30.0)},
					Percent: option.Some(60.0),
					Type:    "dashboard",
				}),
			),
		),
	)
}

// Demo: linecap
func Linecap() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small"},
		progress.New(progress.Props{Percent: option.Some(75.0), StrokeLinecap: "butt"}),
		flex.New(
			flex.Props{Wrap: true, Gap: "small", Align: "center"},
			progress.New(progress.Props{Percent: option.Some(75.0), StrokeLinecap: "butt", Type: "circle"}),
			progress.New(progress.Props{Percent: option.Some(75.0), StrokeLinecap: "butt", Type: "dashboard"}),
		),
	)
}

// Demo: steps
func Steps() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small"},
		progress.New(progress.Props{Percent: option.Some(50.0), Steps: option.Some(3.0)}),
		progress.New(progress.Props{Percent: option.Some(30.0), Steps: option.Some(5.0)}),
		progress.New(progress.Props{Percent: option.Some(100.0), Steps: option.Some(5.0), Size: "small", StrokeColor: "#389e0d"}),
		progress.New(progress.Props{
			Percent:     option.Some(60.0),
			Steps:       option.Some(5.0),
			StrokeColor: []string{"#389e0d", "#389e0d", "#ff4d4f"},
		}),
	)
}

// Demo: size
func Size() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small"},
		flex.New(
			flex.Props{Orientation: flex.Vertical, Gap: "small", Style: semantic.Style{"width": "300px", "max-width": "100%"}},
			progress.New(progress.Props{Percent: option.Some(50.0)}),
			progress.New(progress.Props{Percent: option.Some(50.0), Size: "small"}),
			progress.New(progress.Props{Percent: option.Some(50.0), Size: []any{300, 20}}),
		),
		flex.New(
			flex.Props{Wrap: true, Gap: 30, Align: "center"},
			progress.New(progress.Props{Percent: option.Some(50.0), Type: "circle"}),
			progress.New(progress.Props{Percent: option.Some(50.0), Type: "circle", Size: "small"}),
			progress.New(progress.Props{Percent: option.Some(50.0), Type: "circle", Size: 20}),
		),
		flex.New(
			flex.Props{Wrap: true, Gap: 30, Align: "center"},
			progress.New(progress.Props{Percent: option.Some(50.0), Type: "dashboard"}),
			progress.New(progress.Props{Percent: option.Some(50.0), Type: "dashboard", Size: "small"}),
			progress.New(progress.Props{Percent: option.Some(50.0), Type: "dashboard", Size: 20}),
		),
		flex.New(
			flex.Props{Wrap: true, Gap: 30, Align: "center"},
			progress.New(progress.Props{Steps: option.Some(3.0), Percent: option.Some(50.0)}),
			progress.New(progress.Props{Steps: option.Some(3.0), Percent: option.Some(50.0), Size: "small"}),
			progress.New(progress.Props{Steps: option.Some(3.0), Percent: option.Some(50.0), Size: 20}),
			progress.New(progress.Props{Steps: option.Some(3.0), Percent: option.Some(50.0), Size: []any{20, 30}}),
		),
	)
}

// Demo: info-position
func InfoPosition() templ.Component {
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small"},
		progress.New(progress.Props{
			Percent:         option.Some(0.0),
			StrokeColor:     "#E6F4FF",
			Size:            []any{200, 20},
			PercentPosition: progress.PercentPosition{Align: "center", Type: "inner"},
		}),
		progress.New(progress.Props{
			Percent:         option.Some(10.0),
			Size:            []any{300, 20},
			PercentPosition: progress.PercentPosition{Align: "center", Type: "inner"},
		}),
		progress.New(progress.Props{
			Percent:         option.Some(50.0),
			StrokeColor:     "#B7EB8F",
			Size:            []any{300, 20},
			PercentPosition: progress.PercentPosition{Align: "start", Type: "inner"},
		}),
		progress.New(progress.Props{
			Percent:         option.Some(60.0),
			StrokeColor:     "#001342",
			Size:            []any{300, 20},
			PercentPosition: progress.PercentPosition{Align: "end", Type: "inner"},
		}),
		progress.New(progress.Props{
			Percent:         option.Some(100.0),
			Size:            []any{400, 20},
			PercentPosition: progress.PercentPosition{Align: "center", Type: "inner"},
		}),
		progress.New(progress.Props{Percent: option.Some(60.0), PercentPosition: progress.PercentPosition{Align: "start", Type: "outer"}}),
		progress.New(progress.Props{Percent: option.Some(100.0), PercentPosition: progress.PercentPosition{Align: "start", Type: "outer"}}),
		progress.New(progress.Props{
			Percent:         option.Some(60.0),
			Size:            "small",
			PercentPosition: progress.PercentPosition{Align: "center", Type: "outer"},
		}),
		progress.New(progress.Props{Percent: option.Some(100.0), PercentPosition: progress.PercentPosition{Align: "center", Type: "outer"}}),
	)
}

// Demo: gradient-line
func GradientLine() templ.Component {
	twoColors := progress.Gradient{{Position: "0%", Color: "#108ee9"}, {Position: "100%", Color: "#87d068"}}
	conic := progress.Gradient{
		{Position: "0%", Color: "#87d068"},
		{Position: "50%", Color: "#ffe58f"},
		{Position: "100%", Color: "#ffccc7"},
	}
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small"},
		progress.New(progress.Props{Percent: option.Some(99.9), StrokeColor: twoColors}),
		progress.New(progress.Props{
			Percent:     option.Some(50.0),
			Status:      "active",
			StrokeColor: progress.Gradient{{Position: "from", Color: "#108ee9"}, {Position: "to", Color: "#87d068"}},
		}),
		flex.New(
			flex.Props{Wrap: true, Gap: "small", Align: "center"},
			progress.New(progress.Props{Percent: option.Some(90.0), Type: "circle", StrokeColor: twoColors}),
			progress.New(progress.Props{Percent: option.Some(100.0), Type: "circle", StrokeColor: twoColors}),
			progress.New(progress.Props{Percent: option.Some(93.0), Type: "circle", StrokeColor: conic}),
		),
		flex.New(
			flex.Props{Wrap: true, Gap: "small", Align: "center"},
			progress.New(progress.Props{Percent: option.Some(90.0), Type: "dashboard", StrokeColor: twoColors}),
			progress.New(progress.Props{Percent: option.Some(100.0), Type: "dashboard", StrokeColor: twoColors}),
			progress.New(progress.Props{Percent: option.Some(93.0), Type: "dashboard", StrokeColor: conic}),
		),
	)
}

// Demo: dashboard
func Dashboard(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type options struct {
		Degree    float64 `json:"degree"`
		Placement string  `json:"placement"`
	}
	const id = "progress-dashboard"
	initial := options{Degree: 50, Placement: "bottom"}
	preview := func(v options) templ.Component {
		return progress.New(progress.Props{
			ID:           id + "-chart",
			Key:          key.String("dashboard"),
			Type:         progress.Dashboard,
			GapDegree:    option.Some(v.Degree),
			GapPlacement: v.Placement,
			Percent:      option.Some(30.0),
		})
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
			form.Item(
				form.ItemProps{Name: form.Path("degree"), Label: "gapDegree"},
				segmented.New(segmented.Props[float64]{
					Style:   semantic.Style{"max-width": "100%", "overflow-x": "auto"},
					Options: []segmented.Option[float64]{{Value: 50, Label: content.Text("50")}, {Value: 100, Label: content.Text("100")}},
				}),
			),
			form.Item(
				form.ItemProps{Name: form.Path("placement"), Label: "gapPlacement"},
				segmented.New(segmented.Props[string]{
					Style: semantic.Style{"max-width": "100%", "overflow-x": "auto"},
					Options: []segmented.Option[string]{
						{Value: "start", Label: content.Text("start")},
						{Value: "end", Label: content.Text("end")},
						{Value: "top", Label: content.Text("top")},
						{Value: "bottom", Label: content.Text("bottom")},
					},
				}),
			),
		),
		antgo.Region(id, preview(initial)),
	), nil
}

// Demo: circle-steps
func CircleSteps(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type options struct {
		Count float64 `json:"count"`
		Gap   float64 `json:"gap"`
	}
	const id = "progress-steps"
	initial := options{Count: 5, Gap: 7}
	preview := func(v options) templ.Component {
		return progress.New(progress.Props{
			ID:          id + "-circle",
			Key:         key.String("circle"),
			Type:        progress.Circle,
			StepOptions: &progress.StepOptions{Count: v.Count, Gap: option.Some(v.Gap)},
			Percent:     option.Some(100.0),
			StrokeWidth: option.Some(20.0),
			RailColor:   option.Some("rgba(0,0,0,0.06)"),
		})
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
			form.Item(
				form.ItemProps{Name: form.Path("count"), Label: "Custom count"},
				slider.New(slider.Props[float64]{Min: option.Some(2.0), Max: option.Some(10.0)}),
			),
			form.Item(
				form.ItemProps{Name: form.Path("gap"), Label: "Custom gap"},
				slider.New(slider.Props[float64]{Step: option.Some(4.0), Max: option.Some(40.0)}),
			),
		),
		flex.New(
			flex.Props{Gap: "medium", Wrap: true},
			progress.New(progress.Props{
				Type:        progress.Dashboard,
				Steps:       option.Some(8.0),
				Percent:     option.Some(50.0),
				StrokeWidth: option.Some(20.0),
				RailColor:   option.Some("rgba(0,0,0,0.06)"),
			}),
			antgo.Region(id, preview(initial)),
		),
	), nil
}

// Demo: dynamic
func Dynamic(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const controlsID = "progress-dynamic-controls"
	percent := state.New("progress-dynamic-percent", 0.0)
	actions := map[int]event.Binding[button.Click]{}
	controls := func(value int) templ.Component {
		return space.Compact(
			space.CompactProps{},
			button.New(button.Props{Disabled: option.Some(value == 0), OnClick: actions[value-10]}, antgo.Text("−")),
			button.New(button.Props{Disabled: option.Some(value == 100), OnClick: actions[value+10]}, antgo.Text("+")),
		)
	}
	for value := 0; value <= 100; value += 10 {
		click, err := event.NewEndpoint[button.Click](
			"/actions/showcase/progress-dynamic-"+strconv.Itoa(value),
			func(context.Context, button.Click) (event.Result, error) {
				return event.Result{
					Commands:  []event.Command{event.Send(state.Set(percent, float64(value)))},
					Fragments: []event.Fragment{event.Replace(controlsID, controls(value))},
				}, nil
			},
			event.WithRegions(controlsID),
		)
		if err != nil {
			return nil, err
		}
		mux.Handle(click.Path(), app.EventHandler(click))
		actions[value] = click.Binding()
	}
	// 只更新按钮区域，让进度条和进度环在原节点上过渡。
	return flex.New(
		flex.Props{Orientation: flex.Vertical, Gap: "small", Align: "start"},
		progress.New(progress.Props{Bind: state.Bind(percent)}),
		progress.New(progress.Props{Type: progress.Circle, Bind: state.Bind(percent)}),
		antgo.Region(controlsID, controls(0)),
	), nil
}

// Demo: style-class
func StyleClass() templ.Component {
	var bars []templ.Component
	for _, percent := range []float64{10, 20, 40, 60, 80, 99} {
		bars = append(
			bars,
			progress.New(progress.Props{
				Percent:    option.Some(percent),
				ClassNames: semantic.ClassNames{"root": "demo-progress-root", "rail": "demo-progress-rail", "track": "demo-progress-track"},
				ResolveSemantic: func(info semantic.Info) semantic.Slots {
					hue := 200 - 2*info.Props.(progress.Props).Percent.Or(0)
					gradient := fmt.Sprintf("linear-gradient(to right,hsla(%g,85%%,65%%,1),hsla(%g,90%%,55%%,0.95))", hue, hue+30)
					return semantic.Slots{Styles: semantic.Styles{
						"track": {"background-image": gradient, "border-radius": "8px", "transition": "all .3s ease"},
						"rail":  {"background-color": "rgba(0,0,0,0.1)", "border-radius": "8px"},
					}}
				},
			}),
		)
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "large"}, bars...)
}
