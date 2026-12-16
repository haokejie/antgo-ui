package demos

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"net/http"

	"github.com/a-h/templ"
)

//go:embed button-loading.json
var buttonLoadingJSON []byte

type buttonLoadingProfile struct {
	ID             string          `json:"id"`
	Scope          string          `json:"scope"`
	Active         bool            `json:"active"`
	Delay          int             `json:"delay"`
	Icon           bool            `json:"icon"`
	Custom         bool            `json:"custom"`
	ProviderCustom bool            `json:"providerCustom"`
	Owned          bool            `json:"owned"`
	Content        *string         `json:"content"`
	Placement      string          `json:"placement"`
	Prefix         string          `json:"prefix"`
	RTL            bool            `json:"rtl"`
	Anchor         bool            `json:"anchor"`
	Disabled       bool            `json:"disabled"`
	Theme          string          `json:"theme"`
	Motion         *bool           `json:"motion"`
	Token          theme.Token     `json:"token"`
	ButtonToken    theme.Token     `json:"buttonToken"`
	Styles         semantic.Styles `json:"styles"`
}

func buttonLoadingProfiles() ([]buttonLoadingProfile, error) {
	var data struct {
		Profiles []buttonLoadingProfile `json:"profiles"`
	}
	err := json.Unmarshal(buttonLoadingJSON, &data)
	return data.Profiles, err
}

func ButtonLoadingEndpoints(mux *http.ServeMux, app *antgo.App) (map[string]event.Binding[button.Click], error) {
	profiles, err := buttonLoadingProfiles()
	if err != nil {
		return nil, err
	}
	bindings := map[string]event.Binding[button.Click]{}
	for _, profile := range profiles {
		ep, err := event.NewEndpoint[button.Click]("/actions/button-loading/"+profile.ID, func(context.Context, button.Click) (event.Result, error) {
			return event.Result{Fragments: []event.Fragment{event.Replace("loading81-region", ButtonLoadingTarget(profile.ID))}}, nil
		}, event.WithRegions("loading81-region"))
		if err != nil {
			return nil, err
		}
		mux.Handle(ep.Path(), app.EventHandler(ep))
		bindings[profile.ID] = ep.Binding()
	}
	return bindings, nil
}

func ButtonLoadingTarget(id string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		profiles, err := buttonLoadingProfiles()
		if err != nil {
			return err
		}
		var p *buttonLoadingProfile
		for i := range profiles {
			if profiles[i].ID == id {
				p = &profiles[i]
				break
			}
		}
		if p == nil {
			return fmt.Errorf("button loading: unknown profile %q", id)
		}
		props := button.Props{ID: "loading81-button", PrefixCls: p.Prefix, Loading: button.LoadingConfig{Active: p.Active, Delay: p.Delay}, IconPlacement: button.IconPlacement(p.Placement), Disabled: option.Some(p.Disabled), Styles: p.Styles}
		icon := func(text string) templ.Component {
			if p.Owned {
				return element.New("span", element.Props{ID: "loading81-icon-" + text, Style: semantic.Style{"color": "rgb(20, 80, 140)"}}, antgo.Text(text))
			}
			return antgo.Text(text)
		}
		if p.Icon {
			props.Icon = icon("I")
		}
		if p.Custom {
			props.Loading.Icon = icon("C")
		}
		if p.Anchor {
			props.Href = "#loading81-destination"
		}
		text := "Loading"
		if p.Content != nil {
			text = *p.Content
		}
		settings := config.Props{ID: "loading81-scope", Theme: &theme.Config{Token: p.Token, Components: map[string]theme.Component{"Button": {Token: p.ButtonToken}}}}
		if p.Scope != "" {
			settings.ID = p.Scope
		}
		if p.ProviderCustom {
			settings.Button = &config.ButtonConfig{LoadingIcon: content.Text("P")}
		}
		if p.Motion != nil {
			if settings.Theme.Token == nil {
				settings.Theme.Token = theme.Token{}
			}
			settings.Theme.Token["motion"] = *p.Motion
		}
		switch p.Theme {
		case "dark":
			settings.Theme.Algorithm = []theme.Algorithm{theme.DarkAlgorithm}
		case "compact":
			settings.Theme.Algorithm = []theme.Algorithm{theme.CompactAlgorithm}
		case "dark-compact":
			settings.Theme.Algorithm = []theme.Algorithm{theme.DarkAlgorithm, theme.CompactAlgorithm}
		}
		if p.RTL {
			settings.Direction = config.RTL
		}
		return config.Provider(settings, button.New(props, antgo.Text(text))).Render(ctx, w)
	})
}

func ButtonLoading(id string, bindings map[string]event.Binding[button.Click]) templ.Component {
	controls := []templ.Component{}
	profiles, err := buttonLoadingProfiles()
	if err != nil {
		return templ.ComponentFunc(func(context.Context, io.Writer) error { return err })
	}
	for _, p := range profiles {
		controls = append(controls, button.New(button.Props{ID: "loading81-to-" + p.ID, OnClick: bindings[p.ID]}, antgo.Text(p.ID)))
	}
	return element.New("main", element.Props{ID: "loading81-host"},
		antgo.Region("loading81-region", ButtonLoadingTarget(id)),
		element.New("div", element.Props{ID: "loading81-drivers"}, controls...),
	)
}

func ButtonLoadingDemo(bindings map[string]event.Binding[button.Click]) Scenario {
	controls := []templ.Component{}
	for _, action := range []struct{ id, label string }{
		{"on", "开始加载"}, {"off", "停止加载"}, {"delay-long", "延迟显示"},
		{"regular-on", "替换图标"}, {"custom-on", "自定义图标"}, {"end-on", "图标在后"},
	} {
		controls = append(controls, button.New(button.Props{OnClick: bindings[action.id]}, antgo.Text(action.label)))
	}
	return Scenario{ID: "button-loading-transitions", Title: "加载切换", Description: "默认图标随加载状态展开、收起；延迟显示前可继续操作，已有图标会随状态替换。也可使用自定义加载图标。", Wide: true, Content: element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "12px"}},
		antgo.Region("loading81-region", ButtonLoadingTarget("off")),
		element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "8px"}}, controls...),
	)}
}
