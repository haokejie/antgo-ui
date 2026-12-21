package buttondemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/wave"
	"time"
)

// Demo: wave
func Wave() templ.Component {
	offset := func(axis, edge string) expr.Expression {
		origin := expr.Get(wave.Node("rect"), expr.Literal(edge))
		return wave.Pixels(expr.Call("subtract", wave.Event(axis), origin))
	}
	inset := wave.Layer{
		Style: semantic.Style{"width": "200px", "height": "200px", "border-radius": "50%",
			"background": "rgba(255,255,255,0.65)"},
		Styles:   map[string]expr.Expression{"left": offset("clientX", "left"), "top": offset("clientY", "top")},
		Duration: time.Second, Easing: "ease-out",
		Keyframes: []wave.Keyframe{
			{Offset: 0, Style: semantic.Style{"transform": "translate(-50%,-50%) scale(0)"}},
			{Offset: 1, Style: semantic.Style{"transform": "translate(-50%,-50%) scale(1)", "opacity": "0"}},
		},
	}
	var rings []wave.Layer
	for i, color := range []string{"#1677ff", "#722ed1", "#eb2f96"} {
		rings = append(rings, wave.Layer{
			Duration: 700 * time.Millisecond, Delay: time.Duration(i) * 100 * time.Millisecond, Easing: "ease-out",
			Style: semantic.Style{"border": "2px solid " + color, "opacity": "0"},
			Keyframes: []wave.Keyframe{
				{Offset: 0, Style: semantic.Style{"opacity": "1", "transform": "scale(1)"}},
				{Offset: 1, Style: semantic.Style{"opacity": "0", "transform": "scale(1.4,2.2)"}},
			},
		})
	}
	sample := func(name string, settings wave.Config) templ.Component {
		p := button.Props{Type: button.Primary}
		if name == "Inset" {
			p.Style = semantic.Style{"overflow": "hidden"}
		}
		return config.Provider(config.Props{Wave: &settings}, button.New(p, antgo.Text(name)))
	}
	custom := func(layers ...wave.Layer) wave.Config {
		return wave.Config{ShowEffect: &wave.Effect{Layers: layers}}
	}
	return flex.New(flex.Props{Wrap: true, Gap: "large"},
		sample("Disabled", wave.Config{Disabled: true}), sample("Default", wave.Config{}),
		sample("Inset", custom(inset)),
		sample("Shake", custom(wave.Layer{Class: "demo-button-shake", Duration: 830 * time.Millisecond})),
		sample("Happy Work", custom(rings...)),
	)
}
