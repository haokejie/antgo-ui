package carouseldemo

import (
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/carousel"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/radio"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"strconv"
	"strings"
)

func slides(p carousel.Props) templ.Component {
	for i := 1; i <= 4; i++ {
		heading := element.New(
			"h3",
			element.Props{Style: semantic.Style{
				"margin":      "0",
				"height":      "160px",
				"color":       "#fff",
				"line-height": "160px",
				"text-align":  "center",
				"background":  "#364d79",
			}},
			antgo.Text(strconv.Itoa(i)),
		)
		p.Slides = append(p.Slides, carousel.Slide{Key: key.String(strconv.Itoa(i)), Content: heading})
	}
	return carousel.New(p)
}

// Demo: basic
func Basic() templ.Component {
	return slides(carousel.Props{})
}

// Demo: placement
func Placement() templ.Component {
	position := state.New("carousel-position", carousel.Top)
	var choices []radio.GroupOption[string]
	for _, label := range []string{"Top", "Bottom", "Start", "End"} {
		choices = append(choices, radio.GroupOption[string]{Label: antgo.Text(label), Value: strings.ToLower(label)})
	}
	return stack(radio.Group(radio.GroupProps[string]{OptionType: radio.ButtonOption, DefaultValue: option.Some(new("top")), Options: choices, OnChange: event.Do[radio.GroupChange[string]](state.Update(position, expr.Get(expr.Values(), expr.Literal("value"))))}), slides(carousel.Props{BindDotPlacement: state.Bind(position)}))
}

// Demo: autoplay
func Autoplay() templ.Component {
	return slides(carousel.Props{Autoplay: true})
}

// Demo: fade
func Fade() templ.Component {
	return slides(carousel.Props{Effect: carousel.Fade})
}

// Demo: arrows
func Arrows() templ.Component {
	return stack(
		slides(carousel.Props{Arrows: true, Infinite: option.Some(false)}),
		slides(carousel.Props{Arrows: true, DotPlacement: carousel.Start, Infinite: option.Some(false)}),
	)
}

// Demo: dot-duration
func DotDuration() templ.Component {
	return slides(carousel.Props{Autoplay: carousel.AutoplayOptions{DotDuration: true}, AutoplaySpeed: option.Some(5000.0)})
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}
