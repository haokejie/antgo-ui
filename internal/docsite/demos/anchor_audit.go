package demos

import (
	"context"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/affix"
	"github.com/haokejie/antgo-ui/components/anchor"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
)

func anchorAuditTargets() templ.Component {
	nodes := []templ.Component{}
	for _, name := range []string{"one", "two", "three"} {
		nodes = append(nodes, element.New("section", element.Props{ID: "anchor-target-" + name, Style: semantic.Style{"height": "260px", "padding-top": "10px", "border-bottom": "1px solid #ddd"}}, antgo.Text(name)))
	}
	return antgo.Group(nodes...)
}
func anchorAuditItems() []anchor.Item {
	return []anchor.Item{
		{ID: "anchor-link-one", Key: key.String("one"), Href: "#anchor-target-one", Title: "One", TargetOffset: option.Some(0.0)},
		{ID: "anchor-link-two", Key: key.String("two"), Href: "#anchor-target-two", Title: []any{"Two ", 2}, Replace: option.Some(true), TargetOffset: option.Some(60.0), Children: []anchor.Item{{ID: "anchor-link-three", Key: key.String("three"), Href: "#anchor-target-three", Title: content.View(input.New(input.Props{ID: "anchor-title-input", DefaultValue: option.Some("real Go title")}))}}},
	}
}
func anchorAuditLegacy(changed bool) templ.Component {
	href, title := "#anchor-target-two", "Second"
	if changed {
		href, title = "#anchor-target-three", "Changed"
	}
	return anchor.Link(anchor.LinkProps{ID: "anchor-legacy-child", Href: href, Title: title, TargetOffset: option.Some(30.0)})
}
func AnchorAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	result := []Scenario{}
	for _, profile := range []string{"scroll", "horizontal", "legacy", "replacement"} {
		change, err := event.NewEndpoint[string]("/events/anchor/"+profile+"/change", func(context.Context, string) (event.Result, error) { return event.Result{}, nil })
		if err != nil {
			return nil, err
		}
		mux.Handle(change.Path(), app.EventHandler(change))
		click, err := event.NewEndpoint[anchor.Click]("/events/anchor/"+profile+"/click", func(context.Context, anchor.Click) (event.Result, error) { return event.Result{}, nil })
		if err != nil {
			return nil, err
		}
		mux.Handle(click.Path(), app.EventHandler(click))
		p := anchor.Props{ID: "anchor-audit", Affix: false, ShowInkInFixed: true, TargetOffset: option.Some(20.0), Bounds: option.Some(5.0), OffsetTop: option.Some(12.0), OnChange: change.Binding(), OnClick: click.Binding(), Items: anchorAuditItems(), Style: semantic.Style{"width": "220px"}, ClassNames: semantic.ClassNames{"itemTitle": "anchor-local-title"}, Styles: semantic.Styles{"root": {"padding-left": "9px"}}}
		var nav templ.Component
		if profile == "horizontal" {
			p.Direction = anchor.Horizontal
			p.ClickOptions.PreventDefault = true
			p.GetCurrentAnchor = expr.If(expr.Call("equal", expr.Value(), expr.Literal("#anchor-target-one")), expr.Literal("#anchor-target-two"), expr.Value())
			nav = anchor.New(p)
		} else if profile == "legacy" {
			p.Items = nil
			p.Affix = &affix.Props{ID: "anchor-audit-affix"}
			p.OffsetTop = option.Some(0.0)
			nav = anchor.New(p, anchor.Link(anchor.LinkProps{ID: "anchor-legacy-one", Href: "#anchor-target-one", Title: "First"}), antgo.Region("anchor-links-region", anchorAuditLegacy(false)))
		} else {
			nav = anchor.New(p)
		}
		controls := []templ.Component{}
		if profile == "legacy" {
			endpoint, err := event.NewEndpoint[button.Click]("/actions/anchor/links", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("anchor-links-region", anchorAuditLegacy(true))}}, nil
			}, event.WithRegions("anchor-links-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
			controls = append(controls, button.New(button.Props{ID: "anchor-update-links", OnClick: endpoint.Binding()}, antgo.Text("Replace legacy link")))
		}
		scrollStyle := semantic.Style{"height": "220px", "width": "380px", "overflow": "auto", "position": "relative", "border": "1px solid #ddd"}
		body := element.New("div", element.Props{Style: semantic.Style{"display": "flex", "gap": "24px", "align-items": "flex-start"}}, nav, element.New("div", element.Props{ID: "anchor-scroll", Style: scrollStyle}, anchorAuditTargets()))
		if profile == "legacy" {
			body = element.New("div", element.Props{ID: "anchor-scroll", Style: scrollStyle}, element.New("div", element.Props{Style: semantic.Style{"height": "40px"}}), nav, anchorAuditTargets())
		}
		if profile == "replacement" {
			scrollStyle["width"] = "100%"
			target := func() templ.Component {
				return element.New("div", element.Props{ID: "anchor-scroll", Style: scrollStyle}, anchorAuditTargets())
			}
			replace, err := event.NewEndpoint[button.Click]("/actions/anchor/replace-target", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("anchor-target-region", target())}}, nil
			}, event.WithRegions("anchor-target-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(replace.Path(), app.EventHandler(replace))
			body = antgo.Group(nav,
				element.New("div", element.Props{ID: "anchor-outer", Style: semantic.Style{"max-height": "260px", "overflow": "auto"}}, antgo.Region("anchor-target-region", target()), element.New("div", element.Props{Style: semantic.Style{"height": "100px"}})),
				button.New(button.Props{ID: "anchor-replace-target", OnClick: replace.Binding()}, antgo.Text("Replace scroll target")))
		}
		provider := config.Props{ID: "anchor-audit-scope", TargetContainer: container.Element("anchor-scroll"), Anchor: &semantic.Config{Class: "anchor-provider", Style: semantic.Style{"padding-left": "3px"}, ClassNames: semantic.ClassNames{"indicator": "anchor-provider-indicator"}, Styles: semantic.Styles{"item": {"padding-left": "18px"}}}, Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "anchor-audit"}, Components: map[string]theme.Component{"Anchor": {Token: theme.Token{"linkPaddingBlock": 6, "linkPaddingInlineStart": 15}}}}}
		result = append(result, Scenario{ID: "anchor-" + profile + "-demo", Title: profile, Description: "Native Anchor scroll, indicator and lifecycle", Content: config.Provider(provider, antgo.Group(body, antgo.Group(controls...))), Wide: true})
	}
	return result, nil
}
