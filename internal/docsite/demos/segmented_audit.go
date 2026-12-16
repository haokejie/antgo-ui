package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	nodes "github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"net/http"
	"strings"

	"github.com/a-h/templ"
)

func segmentedAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/segmented/"+profile+"/change", func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func segmentedAuditTheme(updated bool) theme.Config {
	result := theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "segmented-audit"}}
	if updated {
		result.Token = theme.Token{"colorPrimary": "#722ed1", "controlHeight": 40}
	}
	return result
}

func segmentedAuditSemantic(info semantic.Info) semantic.Slots {
	p := info.Props.(segmented.Props[string])
	size := string(p.Size)
	if size == "" {
		size = "unset"
	}
	return semantic.Slots{ClassNames: semantic.ClassNames{"root": "raw-size-" + size, "label": "resolved-label"}, Styles: semantic.Styles{"label": {"letter-spacing": "1px"}}}
}

func segmentedAuditProps(profile, version string, bound state.Ref[string], change event.Binding[string]) segmented.Props[string] {
	prefix := "segmented-" + profile
	p := segmented.Props[string]{ID: prefix, Key: key.String("segmented-owner"), Name: option.Some(prefix + "-group"), Options: segmented.Values("Daily", "Weekly", "Monthly"), OnChange: change, Attrs: templ.Attributes{"aria-label": "Reporting period", "data-segmented-version": version}}
	switch profile {
	case "basic":
		p.ID = ""
		p.Ref = segmented.NewRef(prefix)
	case "controlled":
		p.Value = option.Some("Daily")
	case "keyboard":
		p.Orientation = segmented.Horizontal
		p.Vertical = option.Some(true)
		p.Options = []segmented.Option[string]{{Value: "a", Label: nodes.Text("Alpha")}, {Value: "b", Label: nodes.Text("Disabled"), Disabled: true}, {Value: "c", Label: nodes.Text("Charlie")}}
	case "vertical":
		p.Orientation = segmented.Vertical
		p.Vertical = option.Some(false)
		p.Shape = segmented.Round
		p.Size = config.Large
		p.Block = true
		p.Style = semantic.Style{"width": "320px", "max-width": "100%"}
		p.Options = []segmented.Option[string]{{Value: "a", Label: nodes.Number(0), Icon: nodes.View(element.HTML("b")(templ.Attributes{"data-segmented-icon": "true"}, antgo.Text("I")))}, {Value: "b", Label: nodes.Text("Weekly"), Icon: nodes.Number(0)}, {Value: "c", Label: nodes.Text("Monthly"), Disabled: true}}
	case "semantic":
		p.ResolveSemantic = segmentedAuditSemantic
		p.Class = "caller-root"
		p.RootClass = "outer-root"
		p.ClassNames = semantic.ClassNames{"item": "local-item", "icon": "local-icon"}
		p.Styles = semantic.Styles{"root": {"outline-offset": "3px"}, "item": {"padding-inline": "4px"}, "label": {"font-weight": "600"}}
		p.Style = semantic.Style{"background-color": "rgb(240, 255, 240)"}
		p.Options = []segmented.Option[string]{{Value: "a", Label: nodes.Text("Alpha"), Icon: nodes.View(element.HTML("b")(templ.Attributes{"data-segmented-icon": "true"}, antgo.Text("I"))), Class: "option-a"}, {Value: "b", Label: nodes.Text("Beta")}}
	case "tooltip":
		p.Options = []segmented.Option[string]{{Value: "a", Label: nodes.Text("Daily"), Title: option.Null[string](), Tooltip: "Daily details"}, {Value: "b", Label: nodes.Number(0), Icon: nodes.View(element.HTML("b")(templ.Attributes{"data-segmented-icon": "true"}, antgo.Text("I"))), Title: option.Some("Explicit title"), Tooltip: tooltip.Props{Title: nodes.Text("Configured details"), Placement: tooltip.Bottom, Arrow: option.Some(false)}}}
	case "thumb":
		p.Options = []segmented.Option[string]{{Value: "a", Label: nodes.Text("Short")}, {Value: "b", Label: nodes.Text("A much longer segment")}, {Value: "c", Label: nodes.Text("Last")}}
	default:
		if !strings.HasPrefix(profile, "region-") {
			panic("segmented audit: unknown profile " + profile)
		}
		p.Bind = state.Bind(bound)
		p.Options = []segmented.Option[string]{{Value: "a", Label: nodes.Text("Alpha")}, {Value: "b", Label: nodes.Text("Beta")}, {Value: "c", Label: nodes.Text("Charlie")}}
		if version != "initial" {
			p.Options = []segmented.Option[string]{{Value: "b", Label: nodes.Text("Beta updated")}, {Value: "a", Label: nodes.Text("Alpha updated")}}
			p.Orientation = segmented.Vertical
		}
	}
	return p
}

func segmentedAuditBody(profile, version string, bound state.Ref[string], change event.Binding[string]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := segmentedAuditProps(profile, version, bound, change)
		renders := 0
		if p.Options[0].Icon.Kind() == "view" {
			icon := p.Options[0].Icon.Component()
			p.Options[0].Icon = nodes.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				renders++
				return icon.Render(ctx, w)
			}))
		}
		children := []templ.Component{element.HTML("button")(templ.Attributes{"id": "segmented-" + profile + "-before", "type": "button"}, antgo.Text("before")), segmented.New(p), element.HTML("button")(templ.Attributes{"id": "segmented-" + profile + "-after", "type": "button"}, antgo.Text("after"))}
		if version == "fail" {
			children = append(children, alert.New(alert.Props{ID: "segmented-" + profile + "-new-alert", Type: alert.Info, Title: nodes.Text("Rejected new resource"), ShowIcon: option.Some(false)}))
		}
		if err := element.New("div", element.Props{Style: semantic.Style{"max-width": "100%"}, Attrs: templ.Attributes{"data-segmented-owner": version}}, antgo.Group(children...)).Render(ctx, w); err != nil {
			return err
		}
		if err := element.HTML("output")(templ.Attributes{"id": "segmented-" + profile + "-renders"}, antgo.Text(fmt.Sprint(renders))).Render(ctx, w); err != nil {
			return err
		}
		if strings.HasPrefix(profile, "region-") {
			return input.New(input.Props{ID: "segmented-" + profile + "-mirror", Bind: state.Bind(bound), ReadOnly: true, Style: semantic.Style{"width": "92px"}}).Render(ctx, w)
		}
		return nil
	})
}

func SegmentedAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	profiles := []string{"basic", "controlled", "keyboard", "vertical", "semantic", "tooltip", "thumb", "numeric", "auto-name", "region-cr", "region-ff"}
	result := make([]Scenario, 0, len(profiles))
	for _, profile := range profiles {
		prefix := "segmented-" + profile
		provider := config.Props{ID: prefix + "-scope", Theme: func() *theme.Config { v := segmentedAuditTheme(false); return &v }()}
		if profile == "keyboard" {
			provider.Direction = config.RTL
		}
		if profile == "vertical" {
			provider.ComponentSize = config.Small
		}
		if profile == "semantic" {
			provider.ComponentSize = config.Large
			provider.ComponentDisabled = option.Some(true)
			provider.Segmented = &semantic.Config{Class: "provider-root", Styles: semantic.Styles{"root": {"background-color": "rgb(255, 240, 240)"}, "label": {"color": "rgb(114, 46, 209)"}}}
		}
		bound := state.New(prefix+"-model", "a")
		var body templ.Component
		if profile == "numeric" {
			change, err := segmentedAuditEndpoint[float64](mux, app, profile)
			if err != nil {
				return nil, err
			}
			body = segmented.New(segmented.Props[float64]{ID: prefix, Name: option.Some(prefix + "-group"), Options: []segmented.Option[float64]{{Value: 0, Label: nodes.Text("Zero")}, {Value: 1.25, Label: nodes.Text("Fraction")}, {Value: 2, Label: nodes.Text("Two")}}, OnChange: change})
		} else if profile == "auto-name" {
			body = antgo.Group(segmented.New(segmented.Props[string]{ID: prefix + "-a", Options: segmented.Values("A", "B")}), segmented.New(segmented.Props[string]{ID: prefix + "-b", Options: segmented.Values("A", "B")}), segmented.New(segmented.Props[string]{ID: prefix + "-null", Name: option.Null[string](), Options: segmented.Values("A", "B")}))
		} else {
			change, err := segmentedAuditEndpoint[string](mux, app, profile)
			if err != nil {
				return nil, err
			}
			body = segmentedAuditBody(profile, "initial", bound, change)
			if strings.HasPrefix(profile, "region-") {
				region := prefix + "-region"
				children := []templ.Component{antgo.Region(region, body)}
				for _, version := range []string{"initial", "refresh", "fail"} {
					endpoint, err := event.NewEndpoint[button.Click]("/actions/segmented/"+profile+"/"+version, func(context.Context, button.Click) (event.Result, error) {
						response := event.Result{Fragments: []event.Fragment{event.Replace(region, segmentedAuditBody(profile, version, bound, change))}}
						if version == "fail" {
							response.Commands = []event.Command{event.Send(state.Set(bound, "rejected-model"))}
						}
						return response, nil
					}, event.WithRegions(region))
					if err != nil {
						return nil, err
					}
					mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
					children = append(children, button.New(button.Props{ID: prefix + "-" + version, OnClick: endpoint.Binding()}, antgo.Text(version)))
				}
				children = append(children, button.New(button.Props{ID: prefix + "-theme", OnClick: event.Do[button.Click](config.SetTheme(prefix+"-scope", segmentedAuditTheme(true)))}, antgo.Text("theme")))
				body = antgo.Group(children...)
			}
		}
		result = append(result, Scenario{ID: prefix + "-demo", Title: profile, Description: "Locked native Segmented value, focus, thumb and content audit", Content: config.Provider(provider, body), Wide: true})
	}
	return result, nil
}
