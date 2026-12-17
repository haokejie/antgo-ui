package watermarkdemo

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/colorpicker"
	"github.com/haokejie/antgo-ui/components/drawer"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/image"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/inputnumber"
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
		Content                           string
		Color                             colorpicker.Color
		FontSize, ZIndex, Rotate          float64
		GapX, GapY, OffsetLeft, OffsetTop *float64
	}
	const id = "watermark-custom"
	color, err := colorpicker.Parse("rgba(0,0,0,0.15)")
	if err != nil {
		return nil, err
	}
	initial := options{Content: "Ant Design", Color: color, FontSize: 16, ZIndex: 11, Rotate: -22, GapX: new(100.0), GapY: new(100.0)}
	number := func(v *float64, def float64) float64 {
		if v == nil {
			return def
		}
		return *v
	}
	preview := func(v options) (templ.Component, error) {
		color, err := v.Color.ToRGBString()
		if err != nil {
			return nil, err
		}
		x, y := number(v.GapX, 100), number(v.GapY, 100)
		p := watermark.Props{
			Content: v.Content, Rotate: option.Some(v.Rotate), ZIndex: option.Some(v.ZIndex),
			Font: watermark.Font{FontSize: v.FontSize, Color: color},
			Gap:  []float64{x, y},
		}
		if v.OffsetLeft != nil || v.OffsetTop != nil {
			p.Offset = []float64{number(v.OffsetLeft, x/2), number(v.OffsetTop, y/2)}
		}
		return watermark.New(p,
			element.New("p", element.Props{}, antgo.Text("The light-speed iteration of the digital world makes products more complex. However, human consciousness and attention resources are limited.")),
			element.New("p", element.Props{}, antgo.Text("The most important visual elements in the interface design, including layout, colors, illustrations and icons, should fully absorb the laws of nature.")),
			image.New(image.Props{Src: "/static/docs/samples/landscape.svg", Alt: option.Some("Landscape"), Width: "100%", Preview: false, Style: semantic.Style{"position": "relative", "z-index": "10"}}),
		), nil
	}
	change, err := event.NewEndpoint[form.ValuesChange]("/actions/showcase/"+id, func(_ context.Context, e form.ValuesChange) (event.Result, error) {
		// ColorPicker 的颜色是独立的值类型，保留它的编码供 Go 读取。
		var values struct {
			options
			Color json.RawMessage
		}
		if err := e.AllValues.Decode(&values); err != nil {
			return event.Result{}, err
		}
		selected, ok, err := e.AllValues.Lookup("Color")
		if err != nil {
			return event.Result{}, err
		}
		if !ok {
			return event.Result{}, fmt.Errorf("missing watermark color")
		}
		raw, err := selected.MarshalJSON()
		if err != nil {
			return event.Result{}, err
		}
		if err = values.options.Color.UnmarshalJSON(raw); err != nil {
			return event.Result{}, err
		}
		body, err := preview(values.options)
		if err != nil {
			return event.Result{}, err
		}
		return event.Result{Fragments: []event.Fragment{event.Replace(id, body)}}, nil
	}, event.WithRegions(id))
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	scale := func(name, label string, min, max float64) templ.Component {
		return form.Item(form.ItemProps{Name: form.Path(name), Label: label},
			slider.New(slider.Props[float64]{Min: option.Some(min), Max: option.Some(max)}))
	}
	field := func(name, label string) templ.Component {
		return form.Item(form.ItemProps{Name: form.Path(name), NoStyle: true},
			inputnumber.New(inputnumber.Props[*float64]{Placeholder: label, Attrs: templ.Attributes{"aria-label": label}, Style: semantic.Style{"width": "100%"}}))
	}
	pair := func(label string, a, b templ.Component) templ.Component {
		return form.Item(form.ItemProps{Label: label}, flex.New(flex.Props{Gap: "small"}, a, b))
	}
	controls := form.New(form.Props[options]{
		Layout: "vertical", Ref: form.NewRef(id+"-controls", option.Some(initial)), OnValuesChange: change.Binding(),
		Style: semantic.Style{"flex": "0 1 280px", "border-inline-start": "1px solid var(--ant-color-split)", "padding-inline-start": "16px"},
	},
		form.Item(form.ItemProps{Name: form.Path("Content"), Label: "Content"}, input.New(input.Props{Placeholder: "Please enter"})),
		form.Item(form.ItemProps{Name: form.Path("Color"), Label: "Color"}, colorpicker.New(colorpicker.Props{})),
		scale("FontSize", "FontSize", 1, 100), scale("ZIndex", "zIndex", 0, 100), scale("Rotate", "Rotate", -180, 180),
		pair("Gap", field("GapX", "gapX"), field("GapY", "gapY")),
		pair("Offset", field("OffsetLeft", "offsetLeft"), field("OffsetTop", "offsetTop")),
	)
	body, err := preview(initial)
	if err != nil {
		return nil, err
	}
	return flex.New(flex.Props{Gap: "medium", Wrap: true},
		element.New("div", element.Props{Style: semantic.Style{"flex": "1 1 300px", "min-width": "0"}}, antgo.Region(id, body)),
		controls,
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
