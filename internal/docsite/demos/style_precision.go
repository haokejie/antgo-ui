package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/affix"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"io"
)

//go:embed style-precision.json
var stylePrecisionJSON []byte

type stylePrecisionProfile struct {
	Pair           string          `json:"pair"`
	ID             string          `json:"id"`
	Component      string          `json:"component"`
	Style          semantic.Style  `json:"style"`
	ProviderStyle  semantic.Style  `json:"providerStyle"`
	Styles         semantic.Styles `json:"styles"`
	ProviderStyles semantic.Styles `json:"providerStyles"`
}

func stylePrecisionProfiles() ([]stylePrecisionProfile, error) {
	var input struct {
		Profiles []stylePrecisionProfile `json:"profiles"`
	}
	if err := json.Unmarshal(stylePrecisionJSON, &input); err != nil {
		return nil, err
	}
	return input.Profiles, nil
}
func StylePrecisionIDs() ([]string, error) {
	rows, err := stylePrecisionProfiles()
	if err != nil {
		return nil, err
	}
	ids := make([]string, 0, len(rows))
	for _, p := range rows {
		ids = append(ids, p.ID)
	}
	return ids, nil
}
func StylePrecisionPairs() (map[string]string, error) {
	rows, err := stylePrecisionProfiles()
	if err != nil {
		return nil, err
	}
	known := map[string]bool{}
	for _, p := range rows {
		known[p.ID] = true
	}
	pairs := map[string]string{}
	for _, p := range rows {
		if p.Pair != "" {
			if !known[p.Pair] {
				return nil, fmt.Errorf("style precision: missing pair %q", p.Pair)
			}
			pairs[p.ID] = p.Pair
		}
	}
	return pairs, nil
}
func StylePrecisionTarget(id string) templ.Component {
	return stylePrecisionTarget(id, state.New("precision-disabled", false))
}
func stylePrecisionTarget(id string, disabled state.Ref[bool]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		rows, err := stylePrecisionProfiles()
		if err != nil {
			return err
		}
		var selected *stylePrecisionProfile
		for i := range rows {
			if rows[i].ID == id {
				selected = &rows[i]
				break
			}
		}
		if selected == nil {
			return fmt.Errorf("style precision: unknown profile %q", id)
		}
		p := *selected
		style := semantic.Style{"height": "40px", "margin": "0px", "padding": "0px", "position": "absolute", "top": "200.03125px", "width": "280px"}
		for name, value := range p.Style {
			style[name] = value
		}
		var target templ.Component
		var defaults config.Props
		switch p.Component {
		case "affix":
			defaults.Affix = &config.AffixConfig{Style: p.ProviderStyle}
			target = affix.New(affix.Props{ID: "precision-root", Target: container.Element("precision-target"), OffsetBottom: option.Some(0.0), Style: style}, element.New("span", element.Props{ID: "precision-child", Style: semantic.Style{"display": "block", "height": "40px"}}, antgo.Text("Threshold boundary")))
		case "button", "anchor":
			defaults.Button = &config.ButtonConfig{Style: p.ProviderStyle, Styles: p.ProviderStyles}
			props := button.Props{ID: "precision-root", Style: style, Styles: p.Styles, Icon: antgo.Text("i")}
			if p.Component == "anchor" {
				props.Href = "#precision-destination"
			}
			target = button.New(props, antgo.Text("Precision"))
		case "textarea":
			defaults.TextArea = &config.TextAreaConfig{Config: semantic.Config{Style: p.ProviderStyle, Styles: p.ProviderStyles}}
			target = input.TextArea(input.TextAreaProps{ID: "precision-root", Style: style, Styles: p.Styles, Value: option.Some("Precision"), DisabledWhen: state.Truth(disabled)})
		case "divider":
			defaults.Divider = &semantic.Config{Style: p.ProviderStyle, Styles: p.ProviderStyles}
			target = divider.New(divider.Props{ID: "precision-root", Style: style, Styles: p.Styles}, antgo.Text("Precision"))
		default:
			return fmt.Errorf("style precision: invalid component %q", p.Component)
		}
		return config.Provider(defaults, target).Render(ctx, w)
	})
}
func StylePrecision(id string, refresh, switchProfile event.Binding[button.Click]) templ.Component {
	disabled := state.New("precision-disabled", false)
	drivers := []templ.Component{button.New(button.Props{ID: "precision-refresh", OnClick: refresh}, antgo.Text("Refresh"))}
	drivers = append(drivers, button.New(button.Props{ID: "precision-toggle", OnClick: event.Do[button.Click](state.Toggle(disabled))}, antgo.Text("Toggle disabled")))
	if switchProfile.IsSet() {
		drivers = append(drivers, button.New(button.Props{ID: "precision-switch", OnClick: switchProfile}, antgo.Text("Switch precision")))
	}
	return element.New("main", element.Props{ID: "precision-host", Style: semantic.Style{"font-family": "monospace", "font-size": "18px", "line-height": "2", "box-sizing": "content-box"}},
		element.New("div", element.Props{ID: "precision-target", Style: semantic.Style{"position": "relative", "margin-top": "70.49px", "width": "360px", "height": "240px", "padding": "0px", "border": "0px", "overflow": "auto", "box-sizing": "content-box"}}, antgo.Region("precision-region", stylePrecisionTarget(id, disabled))),
		element.New("div", element.Props{Style: semantic.Style{"position": "fixed", "bottom": "8px", "right": "8px"}}, antgo.Group(drivers...)),
	)
}
