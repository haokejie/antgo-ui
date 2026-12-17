package affixdemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/affix"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

// Demo: basic
func Basic() templ.Component {
	var examples []templ.Component
	for _, edge := range []string{"top", "bottom"} {
		id := "affix-" + edge
		offset := state.New(id+"-offset", 100.0)
		next := expr.If(expr.Call("equal", expr.Value(), expr.Literal(200)), expr.Literal(100), expr.Call("add", expr.Value(), expr.Literal(10)))
		p := affix.Props{ID: id + "-pin"}
		if edge == "top" {
			p.BindOffsetTop = state.Bind(offset)
		} else {
			p.BindOffsetBottom = state.Bind(offset)
		}
		examples = append(examples, affix.New(p, button.New(button.Props{ID: id + "-button", Type: button.Primary, OnClick: event.Do[button.Click](state.Update(offset, next))}, antgo.Text("Affix "+edge))))
	}
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "large", Align: "start"}, examples...)
}

// Demo: on-change
func OnChange() templ.Component {
	status := state.New("affix-status", "affixed = false")
	label := expr.Call("concat", expr.Literal("affixed = "), expr.String(expr.Get(expr.Values(), expr.Literal("affixed"))))
	return antgo.Group(
		affix.New(affix.Props{OffsetTop: option.Some(120.0), OnChange: event.Do[affix.Change](state.Update(status, label))},
			button.New(button.Props{}, antgo.Text("120px to affix top"))),
		antgo.TextBind(state.Bind(status)),
	)
}

// Demo: target
func Target() templ.Component {
	const id = "affix-container"
	return element.New(
		"div",
		element.Props{
			ID: id,
			Style: semantic.Style{
				"width":            "100%",
				"height":           "100px",
				"overflow":         "auto",
				"box-shadow":       "0 0 0 1px #1677ff",
				"scrollbar-width":  "thin",
				"scrollbar-gutter": "stable",
			},
		},
		element.New(
			"div",
			element.Props{Style: semantic.Style{"height": "1000px"}},
			affix.New(
				affix.Props{Target: container.Element(id)},
				button.New(button.Props{Type: button.Primary}, antgo.Text("Fixed at the top of container")),
			),
		),
	)
}
