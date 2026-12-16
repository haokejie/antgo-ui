package demos

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/checkbox"
	"github.com/haokejie/antgo-ui/components/drawer"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/watermark"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"
)

const watermarkAuditSVG = "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%20width='8'%20height='8'%3E%3Crect%20width='8'%20height='8'%20fill='%2300ffff'/%3E%3Crect%20width='4'%20height='4'%20fill='%23ff00ff'/%3E%3C/svg%3E"

func watermarkAuditTheme(changed bool) theme.Config {
	result := theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "watermark-audit"}}
	if changed {
		result.Token = theme.Token{"colorFill": "rgba(114,46,209,0.3)", "fontSizeLG": 24, "zIndexPopupBase": 1500}
	}
	return result
}
func watermarkAuditChildren(id string) templ.Component {
	return element.New("div", element.Props{Style: semantic.Style{"padding": "12px"}}, input.New(input.Props{ID: id + "-input", DefaultValue: option.Some("draft")}), checkbox.New(checkbox.Props{ID: id + "-checkbox"}, antgo.Text("Choice")))
}
func watermarkAuditProps(id string, remove event.Binding[watermark.Remove]) watermark.Props {
	return watermark.Props{ID: id, Key: key.String(id), Content: "Ant Design", OnRemove: remove, Style: semantic.Style{"width": "360px", "height": "150px", "max-width": "100%"}}
}
func watermarkAuditText() templ.Component {
	stops := []watermark.ColorStop{{Offset: 0, Color: "#f5222d"}, {Offset: 1, Color: "#1677ff"}}
	children := []templ.Component{}
	for _, name := range []string{"basic", "mixed", "linear", "radial", "conic", "pattern"} {
		id := "watermark-text-" + name
		p := watermarkAuditProps(id, event.Binding[watermark.Remove]{})
		switch name {
		case "mixed":
			p.Content = []any{"Top", watermark.Text{Text: "Italic", Font: watermark.Font{FontSize: "20", FontWeight: 700, FontStyle: "italic", FontFamily: option.Some("serif"), TextAlign: "start"}}}
			p.Font.FontSize = 18
			p.Rotate = option.Some(0.0)
			p.Gap = []float64{32, 18}
			p.Offset = []float64{70, -20}
		case "linear":
			p.Content = "Gradient"
			p.Font.Color = watermark.LinearGradient{X1: 240, Stops: stops}
		case "radial":
			p.Content = "Gradient"
			p.Font.Color = watermark.RadialGradient{X0: 90, Y0: 20, R0: 2, X1: 90, Y1: 20, R1: 90, Stops: stops}
		case "conic":
			p.Content = "Gradient"
			p.Font.Color = watermark.ConicGradient{StartAngle: 0.5, X: 90, Y: 20, Stops: stops}
		case "pattern":
			p.Content = "Pattern"
			p.Font.FontSize = 24
			p.Font.Color = watermark.Pattern{Image: watermarkAuditSVG, Repetition: "repeat", Transform: &watermark.Matrix{1, 0, 0, 1, 2, 3}}
		}
		children = append(children, watermark.New(p, antgo.Text(name)))
	}
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "flex-direction": "column", "gap": "12px"}}, antgo.Group(children...))
}
func watermarkAuditImages() templ.Component {
	children := []templ.Component{}
	for _, name := range []string{"good", "broken"} {
		p := watermarkAuditProps("watermark-image-"+name, event.Binding[watermark.Remove]{})
		p.Image = watermarkAuditSVG
		p.Content = "Fallback"
		p.Width = option.Some(137.0)
		p.Height = option.Some(37.0)
		p.Rotate = option.Some(13.5)
		p.Font.FontSize = 20
		if name == "broken" {
			p.Image = "data:image/png;base64,bm90LXBuZw=="
			p.Width = option.Value[float64]{}
			p.Height = option.Value[float64]{}
		}
		children = append(children, watermark.New(p, antgo.Text(name)))
	}
	return antgo.Group(children...)
}
func watermarkAuditLifecycle(version string, remove event.Binding[watermark.Remove]) templ.Component {
	if version == "hidden" {
		return element.HTML("div")(templ.Attributes{"data-watermark-version": "hidden"}, antgo.Text("hidden"))
	}
	p := watermarkAuditProps("watermark-lifecycle", remove)
	p.Content = "Lifecycle"
	if version == "refresh" {
		p.Content = []string{"Updated", "Watermark"}
		p.Rotate = option.Some(8.0)
		p.Gap = []float64{45, 70}
		p.Offset = []float64{10, 90}
	}
	return watermark.New(p, watermarkAuditChildren("watermark-lifecycle"))
}

func watermarkPanelAudit(remove event.Binding[watermark.Remove]) templ.Component {
	dialog, sheet := state.New("wm-dialog", false), state.New("wm-sheet", false)
	open := func(id string, model state.Ref[bool]) templ.Component {
		return button.New(button.Props{ID: id, OnClick: event.Do[button.Click](state.Set(model, true))}, antgo.Text("Open "+id))
	}
	inner := drawer.New(drawer.Props{ID: "wm-drawer", Title: content.Text("Details"), Bind: state.Bind(sheet), OnClose: event.Do[drawer.Close](state.Set(sheet, false)), DestroyOnHidden: option.Some(true)}, input.New(input.Props{ID: "wm-inner-draft"}))
	outer := modal.New(modal.Props{ID: "wm-modal", Bind: state.Bind(dialog), OnCancel: event.Do[event.DOMEvent](state.Set(dialog, false)), Title: content.Text("Document"), DestroyOnHidden: option.Some(true), Footer: content.Null()}, input.New(input.Props{ID: "wm-draft"}), open("wm-more", sheet), inner)
	return watermark.New(watermark.Props{ID: "wm-document", Content: "Internal", OnRemove: remove, Style: semantic.Style{"height": "180px"}}, open("wm-open", dialog), outer)
}

func WatermarkAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	result := []Scenario{}
	for _, profile := range []string{"text", "images", "mutation", "lifecycle", "panels"} {
		endpoint, err := event.NewEndpoint[watermark.Remove]("/events/watermark/"+profile+"/remove", func(context.Context, watermark.Remove) (event.Result, error) { return event.Result{}, nil })
		if err != nil {
			return nil, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		remove := endpoint.Binding()
		var body templ.Component
		switch profile {
		case "text":
			body = watermarkAuditText()
		case "panels":
			body = watermarkPanelAudit(remove)
		case "images":
			body = watermarkAuditImages()
		case "mutation":
			p := watermarkAuditProps("watermark-mutation", remove)
			p.Content = "MutationObserver"
			body = watermark.New(p, watermarkAuditChildren("watermark-mutation"))
		case "lifecycle":
			region := "watermark-audit-region"
			children := []templ.Component{antgo.Region(region, watermarkAuditLifecycle("initial", remove))}
			for _, version := range []string{"refresh", "hidden", "show"} {
				action, err := event.NewEndpoint[button.Click]("/actions/watermark/"+version, func(context.Context, button.Click) (event.Result, error) {
					return event.Result{Fragments: []event.Fragment{event.Replace(region, watermarkAuditLifecycle(version, remove))}}, nil
				}, event.WithRegions(region))
				if err != nil {
					return nil, err
				}
				mux.Handle(action.Path(), app.EventHandler(action))
				children = append(children, button.New(button.Props{ID: "watermark-" + version, OnClick: action.Binding()}, antgo.Text(version)))
			}
			children = append(children, button.New(button.Props{ID: "watermark-theme", OnClick: event.Do[button.Click](config.SetTheme("watermark-lifecycle-scope", watermarkAuditTheme(true)))}, antgo.Text("theme")))
			body = antgo.Group(children...)
		}
		provider := config.Props{ID: "watermark-" + profile + "-scope", Theme: func() *theme.Config { v := watermarkAuditTheme(false); return &v }(), Watermark: &semantic.Config{Class: "watermark-provider", Style: semantic.Style{"border-top": "1px solid rgb(200,200,200)"}}}
		result = append(result, Scenario{ID: "watermark-" + profile + "-demo", Title: profile, Description: fmt.Sprintf("Native Watermark %s audit", profile), Content: config.Provider(provider, body), Wide: true})
	}
	return result, nil
}
