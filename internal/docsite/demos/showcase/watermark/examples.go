package watermarkdemo

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/drawer"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/slider"
	"github.com/haokejie/antgo-ui/components/watermark"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strconv"
)

func box(p watermark.Props) templ.Component {
	return watermark.New(p, element.New("div", element.Props{Style: semantic.Style{"height": "500px"}}))
}

// Demo: basic
func Basic() templ.Component {
	return box(watermark.Props{Content: "Ant Design"})
}

// Demo: multi-line
func MultiLine() templ.Component {
	return box(watermark.Props{Content: []watermark.Text{{Text: "Ant Design"}, {Text: "Happy Working", Font: watermark.Font{FontSize: 12}}}})
}

// Demo: image
func Image() templ.Component {
	return box(watermark.Props{Height: option.Some(48.0), Width: option.Some(48.0), Image: "/static/home/mark.webp"})
}

// Demo: custom
func Custom(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type options struct {
		Text   string  `json:"text"`
		Color  string  `json:"color"`
		Size   float64 `json:"size"`
		Rotate float64 `json:"rotate"`
		Gap    float64 `json:"gap"`
	}
	const id = "watermark-custom"
	initial := options{Text: "Ant Design", Color: "rgba(0,0,0,0.15)", Size: 16, Rotate: -22, Gap: 100}
	preview := func(v options) templ.Component {
		return box(watermark.Props{
			Content: v.Text,
			Rotate:  option.Some(v.Rotate),
			Font:    watermark.Font{FontSize: v.Size, Color: v.Color},
			Gap:     []float64{v.Gap, v.Gap},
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
			form.Item(form.ItemProps{Name: form.Path("text"), Label: "Content"}, input.New(input.Props{})),
			form.Item(form.ItemProps{Name: form.Path("color"), Label: "Color"}, input.New(input.Props{})),
			form.Item(
				form.ItemProps{Name: form.Path("size"), Label: "Font Size"},
				slider.New(slider.Props[float64]{Min: option.Some(8.0), Max: option.Some(48.0)}),
			),
			form.Item(
				form.ItemProps{Name: form.Path("rotate"), Label: "Rotate"},
				slider.New(slider.Props[float64]{Min: option.Some(-180.0), Max: option.Some(180.0)}),
			),
			form.Item(
				form.ItemProps{Name: form.Path("gap"), Label: "Gap"},
				slider.New(slider.Props[float64]{Max: option.Some(300.0)}),
			),
		),
		antgo.Region(id, preview(initial)),
	), nil
}

// Demo: portal
func Portal() templ.Component {
	var controls, panels []templ.Component
	for i, label := range []string{"Show in Modal", "Show in Drawer", "Not Show in Drawer"} {
		open := state.New("watermark-open-"+strconv.Itoa(i), false)
		controls = append(
			controls,
			button.New(button.Props{Type: button.Primary, OnClick: event.Do[button.Click](state.Set(open, true))}, antgo.Text(label)),
		)
		placeholder := flex.New(
			flex.Props{
				Align:   "center",
				Justify: "center",
				Style:   semantic.Style{"height": "300px", "background-color": "rgba(150,150,150,.2)"},
			},
			antgo.Text("A mock height"),
		)
		panel := drawer.New(
			drawer.Props{
				Bind:            state.Bind(open),
				Title:           content.Text("Drawer"),
				DestroyOnHidden: option.Some(true),
				OnClose:         event.Do[drawer.Close](state.Set(open, false)),
			},
			placeholder,
		)
		if i == 0 {
			close := event.Do[event.DOMEvent](state.Set(open, false))
			panel = modal.New(modal.Props{
				Bind:            state.Bind(open),
				Title:           content.Text("Modal"),
				DestroyOnHidden: option.Some(true),
				OnOk:            close,
				OnCancel:        close,
			}, placeholder)
		}
		panels = append(panels, watermark.New(watermark.Props{Content: "Ant Design", Inherit: option.Some(i != 2)}, panel))
	}
	return antgo.Group(flex.New(flex.Props{Gap: "small", Wrap: true}, controls...), antgo.Group(panels...))
}
