package ratedemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/rate"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strconv"
)

// Demo: basic
func Basic() templ.Component {
	return rate.New(rate.Props{})
}

// Demo: size
func Size() templ.Component {
	return stack(rate.New(rate.Props{Size: config.Large}), rate.New(rate.Props{}), rate.New(rate.Props{Size: config.Small}))
}

// Demo: half
func Half() templ.Component {
	return rate.New(rate.Props{AllowHalf: true, DefaultValue: option.Some(2.5)})
}

// Demo: text
func Text() templ.Component {
	labels := []string{"terrible", "bad", "normal", "good", "wonderful"}
	description := state.New("rate-description", labels[2])
	score := expr.Values()
	label := expr.If(expr.Boolean(score), expr.Get(expr.Literal(labels), expr.Call("subtract", score, expr.Literal(1))), expr.Literal(""))
	return stack(
		rate.New(rate.Props{DefaultValue: option.Some(3.0),
			Tooltips: []any{labels[0], rate.Tooltip{Title: content.Text(labels[1]), Placement: "top"}, labels[2], labels[3], labels[4]},
			OnChange: event.Do[rate.Change](state.Update(description, label))}),
		antgo.TextBind(state.Bind(description)),
	)
}

// Demo: disabled
func Disabled() templ.Component {
	return rate.New(rate.Props{Disabled: option.Some(true), DefaultValue: option.Some(2.0)})
}

// Demo: clear
func Clear() templ.Component {
	return stack(
		row(rate.New(rate.Props{DefaultValue: option.Some(3.0)}), antgo.Text("allowClear: true")),
		row(
			rate.New(rate.Props{DefaultValue: option.Some(3.0), AllowClear: option.Some(false)}),
			antgo.Text("allowClear: false"),
		),
	)
}

// Demo: character
func Character() templ.Component {
	return stack(
		rate.New(rate.Props{Character: content.View(icons.HeartOutlined()), AllowHalf: true}),
		rate.New(rate.Props{Character: content.Text("A"), AllowHalf: true, Style: semantic.Style{"font-size": "36px"}}),
		rate.New(rate.Props{Character: content.Text("好"), AllowHalf: true}),
	)
}

// Demo: character-function
func CharacterFunction(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	faces := []templ.Component{icons.FrownOutlined(), icons.FrownOutlined(), icons.MehOutlined(), icons.SmileOutlined(), icons.SmileOutlined()}
	numbers, err := rate.NewRenderer(
		"/queries/rate-numbers",
		rate.Props{
			Ref:          rate.NewRef("rate-numbers"),
			DefaultValue: option.Some(2.0),
			Character:    rate.CharacterFunc(func(info rate.CharacterInfo) content.Node { return content.Text(strconv.Itoa(info.Index + 1)) }),
		},
		rate.RendererConfig{Version: "numbers@1"},
	)
	if err != nil {
		return nil, err
	}
	icons, err := rate.NewRenderer(
		"/queries/rate-icons",
		rate.Props{
			Ref:          rate.NewRef("rate-icons"),
			DefaultValue: option.Some(3.0),
			Character:    rate.CharacterFunc(func(info rate.CharacterInfo) content.Node { return content.View(faces[info.Index]) }),
		},
		rate.RendererConfig{Version: "icons@1"},
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(numbers.Path(), app.EventHandler(numbers))
	mux.Handle(icons.Path(), app.EventHandler(icons))
	return stack(numbers.Rate(), icons.Rate()), nil
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "flex-start"}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"}, items...)
}
