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
		rate.New(rate.Props{Character: content.View(heartIcon()), AllowHalf: true}),
		rate.New(rate.Props{Character: content.Text("A"), AllowHalf: true, Style: semantic.Style{"font-size": "36px"}}),
		rate.New(rate.Props{Character: content.Text("好"), AllowHalf: true}),
	)
}

// Demo: character-function
func CharacterFunction(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	faces := []templ.Component{frownIcon(), frownIcon(), neutralIcon(), smileIcon(), smileIcon()}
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

func heartIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21 3.5 12C-2 4 7-1 12 6c5-7 14-2 8.5 6Z"/></svg></span>`)
}

func smileIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 9v.6m7-.6v.6M8 14q4 5 8 0"/></svg></span>`)
}

func frownIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 9v.6m7-.6v.6M8 17q4-5 8 0"/></svg></span>`)
}

func neutralIcon() templ.Component {
	return templ.Raw(`<span class="anticon" aria-hidden="true"><svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M8.5 9v.6m7-.6v.6M8 15h8"/></svg></span>`)
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: "medium", Align: "flex-start"}, items...)
}

func row(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Gap: "small", Wrap: true, Align: "center"}, items...)
}
