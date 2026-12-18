package demos

import (
	"context"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/qrcode"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"
)

const qrcodeAuditIcon = "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='8'%20height='8'%3E%3Crect%20width='8'%20height='8'%20fill='%2300ffff'/%3E%3Crect%20width='4'%20height='4'%20fill='%23ff00ff'/%3E%3C/svg%3E"

func qrcodeAuditTheme(changed bool) theme.Config {
	result := theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "qrcode-audit"}}
	if changed {
		result.Token = theme.Token{"colorText": "#722ed1", "colorBgContainer": "#fffbe6", "borderRadiusLG": 14}
	}
	return result
}
func qrcodeAuditRender() templ.Component {
	nodes := []templ.Component{}
	for _, name := range []string{"svg", "canvas", "segments", "icon", "icon-canvas", "colors"} {
		p := qrcode.Props{ID: "qrcode-render-" + name, Value: "https://ant.design", Type: qrcode.SVG}
		switch name {
		case "canvas":
			p.Type = qrcode.Canvas
		case "segments":
			p.Value = []string{"123456789", "lower", "中文😀"}
			p.Size = option.Some(185.5)
			p.MarginSize = option.Some(3.9)
			p.ErrorLevel = qrcode.H
			p.BoostLevel = option.Some(false)
			p.Attrs = templ.Attributes{"role": "presentation", "aria-label": "segmented QR", "data-business": "root", "title": "QR title"}
		case "icon", "icon-canvas":
			p.Icon = qrcodeAuditIcon
			p.Size = option.Some(180.0)
			p.IconSize = qrcode.IconSize{Width: 37.5, Height: 25}
			p.MarginSize = option.Some(2.0)
			if name == "icon-canvas" {
				p.Type = qrcode.Canvas
			}
		case "colors":
			p.RenderMode = qrcode.Server
			p.Color = option.Some("#722ed1")
			p.BgColor = option.Some("#f0f0f0")
			p.Bordered = option.Some(false)
			p.Size = option.Some(144.0)
			p.Style = semantic.Style{"width": "180px", "height": "132px"}
		}
		nodes = append(nodes, qrcode.New(p))
	}
	return antgo.Group(nodes...)
}
func qrcodeAuditCustom(info qrcode.StatusRenderInfo) content.Node {
	return content.View(element.HTML("div")(nil, antgo.Group(input.New(input.Props{ID: "qrcode-custom-input", DefaultValue: option.Some("draft")}), info.RefreshButton(button.Props{ID: "qrcode-custom-refresh", Type: button.Link}, antgo.Text("Custom: "+info.Locale.Refresh)))))
}
func qrcodeAuditStatus(refresh event.Binding[qrcode.Refresh]) templ.Component {
	nodes := []templ.Component{}
	for _, status := range []qrcode.Status{qrcode.Expired, qrcode.Loading, qrcode.Scanned} {
		nodes = append(nodes, qrcode.New(qrcode.Props{ID: "qrcode-status-" + string(status), Value: "status", Type: qrcode.SVG, Status: status, OnRefresh: refresh}))
	}
	nodes = append(nodes, qrcode.New(qrcode.Props{ID: "qrcode-status-custom", Value: "custom", Status: qrcode.Expired, OnRefresh: refresh, StatusRender: qrcodeAuditCustom}))
	nodes = append(nodes, qrcode.New(qrcode.Props{
		ID: "qrcode-status-prefixed", PrefixCls: "shop-code", Value: "status", Type: qrcode.SVG, Status: qrcode.Scanned,
	}))
	return antgo.Group(nodes...)
}
func qrcodeAuditRegion(updated bool, refresh event.Binding[qrcode.Refresh]) templ.Component {
	p := qrcode.Props{ID: "qrcode-region", Key: key.String("qrcode-region"), Value: "initial", Status: qrcode.Expired, OnRefresh: refresh, StatusRender: qrcodeAuditCustom}
	if updated {
		p.Value = []string{"Updated", "QRCode"}
		p.RenderMode = qrcode.Server
		p.Icon = qrcodeAuditIcon
		p.IconSize = qrcode.IconSize{Width: 32, Height: 24}
		p.Size = option.Some(180.0)
		p.MarginSize = option.Some(2.0)
	}
	return qrcode.New(p)
}
func QRCodeAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenarios := []Scenario{}
	for _, profile := range []string{"render", "status", "region", "icons"} {
		endpoint, err := event.NewEndpoint[qrcode.Refresh]("/events/qrcode/"+profile+"/refresh", func(context.Context, qrcode.Refresh) (event.Result, error) { return event.Result{}, nil })
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		refresh := endpoint.Binding()
		var body templ.Component
		switch profile {
		case "render":
			body = qrcodeAuditRender()
		case "icons":
			// A failed decode must leave all modules intact on the canvas.
			nested := theme.Config{Token: theme.Token{"colorText": "#722ed1"}, CSSVar: &theme.CSSVar{Prefix: option.Some("qr"), Key: "qr-icon-scope"}, Hashed: option.Some(false)}
			body = config.Provider(config.Props{ID: "qr-local", Theme: &nested},
				qrcode.New(qrcode.Props{ID: "qrcode-icons-plain", Value: "nested-icon"}),
				qrcode.New(qrcode.Props{ID: "qrcode-icons-broken", Value: "nested-icon", Icon: "data:image/png;base64,bm90LXBuZw=="}),
				qrcode.New(qrcode.Props{ID: "qrcode-icons-valid", Value: "nested-icon", Icon: qrcodeAuditIcon}),
			)
		case "status":
			body = qrcodeAuditStatus(refresh)
		case "region":
			region := "qrcode-audit-region"
			change, err := event.NewEndpoint[button.Click]("/actions/qrcode/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(region, qrcodeAuditRegion(true, refresh))}}, nil
			}, event.WithRegions(region))
			if err != nil {
				return nil, err
			}
			mux.Handle(change.Path(), app.EventHandler(change))
			body = antgo.Group(antgo.Region(region, qrcodeAuditRegion(false, refresh)), button.New(button.Props{ID: "qrcode-region-refresh", OnClick: change.Binding()}, antgo.Text("Region")), button.New(button.Props{ID: "qrcode-theme", OnClick: event.Do[button.Click](config.SetTheme("qrcode-region-scope", qrcodeAuditTheme(true)))}, antgo.Text("Theme")))
		}
		selected := qrcodeAuditTheme(false)
		provider := config.Props{ID: "qrcode-" + profile + "-scope", Theme: &selected, Locale: locale.ZhCN(), QRCode: &semantic.Config{Class: "qrcode-provider", ClassNames: semantic.ClassNames{"cover": "qrcode-provider-cover"}, Styles: semantic.Styles{"cover": {"color": "rgb(13, 92, 62)"}}}}
		body = element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-wrap": "wrap", "gap": "24px"}}, body)
		scenarios = append(scenarios, Scenario{ID: "qrcode-" + profile + "-demo", Title: profile, Description: "Native QRCode " + profile + " audit", Content: config.Provider(provider, body), Wide: true})
	}
	return scenarios, nil
}
