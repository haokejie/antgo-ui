package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/alert"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/descriptions"
	"github.com/haokejie/antgo-ui/components/input"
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

func descriptionsAuditItem(name string, span any) descriptions.Item {
	return descriptions.Item{Key: key.String(name), Label: nodes.Text("Label " + name), Content: nodes.View(element.HTML("strong")(templ.Attributes{"data-description-item": name}, antgo.Text("Value "+name))), Span: span}
}

func descriptionsAuditSemantic(info semantic.Info) semantic.Slots {
	p := info.Props.(descriptions.Props)
	return semantic.Slots{
		ClassNames: semantic.ClassNames{"root": fmt.Sprintf("resolved-column-%v", p.Column), "label": "resolved-size-" + string(p.Size)},
		Styles:     semantic.Styles{"content": {"padding-inline-start": "7px"}},
	}
}

func descriptionsAuditProps(profile, version string, bound state.Ref[string]) descriptions.Props {
	p := descriptions.Props{ID: "descriptions-" + profile, Key: key.String("descriptions-owner"), Title: nodes.Text("Account details"), Extra: nodes.View(element.HTML("a")(templ.Attributes{"href": "#description-details", "data-description-extra": "true"}, antgo.Text("Details"))), Attrs: templ.Attributes{"aria-label": "Account details", "data-description-owner": version}, Items: []descriptions.Item{descriptionsAuditItem("a", nil), descriptionsAuditItem("b", nil), descriptionsAuditItem("c", nil), descriptionsAuditItem("d", nil)}}
	switch profile {
	case "basic":
		p.Colon = option.Some(false)
		p.Items = []descriptions.Item{
			descriptionsAuditItem("a", nil),
			{Key: key.String("zero"), Label: nodes.Number(0), Content: nodes.Number(0)},
			{Key: key.String("false"), Label: nodes.Bool(false), Content: nodes.Bool(false)},
			{Key: key.String("empty"), Label: nodes.Text(""), Content: nodes.Text("")},
			{Key: key.String("null"), Label: nodes.Null(), Content: nodes.Null()},
			{Key: key.String("fragment"), Label: nodes.View(templ.NopComponent), Content: nodes.Bool(true)},
		}
	case "bordered":
		p.Bordered = true
		p.Column = 3
		p.Items = []descriptions.Item{descriptionsAuditItem("a", 2), descriptionsAuditItem("b", 2), descriptionsAuditItem("c", "filled"), descriptionsAuditItem("d", 1)}
	case "vertical", "vertical-bordered":
		p.Layout = descriptions.Vertical
		p.Bordered = profile == "vertical-bordered"
		p.Colon = option.Some(false)
		p.Items = []descriptions.Item{descriptionsAuditItem("a", 2), descriptionsAuditItem("b", 1), descriptionsAuditItem("c", "filled")}
	case "responsive":
		p.Bordered = true
		p.Column = map[string]int{"xs": 1, "sm": 2, "md": 3, "lg": 4, "xl": 4, "xxl": 5, "xxxl": 6}
		p.Items = []descriptions.Item{descriptionsAuditItem("a", map[string]int{"xs": 1, "sm": 2, "md": 3, "lg": 2, "xl": 1, "xxl": 3, "xxxl": 4}), descriptionsAuditItem("b", 1), descriptionsAuditItem("c", "filled"), descriptionsAuditItem("d", nil)}
	case "rtl":
		p.Bordered = true
		p.Size = config.Small
		p.Attrs["dir"] = "rtl"
	case "semantic":
		p.Bordered = true
		p.Column = map[string]int{"xs": 1, "md": 3}
		p.ResolveSemantic = descriptionsAuditSemantic
		p.ClassNames = semantic.ClassNames{"title": "local-title"}
		p.Styles = semantic.Styles{"title": {"letter-spacing": "1px"}, "label": {"color": "rgb(0, 0, 255)"}}
		p.LabelStyle = semantic.Style{"color": "rgb(255, 0, 0)"}
		p.ContentStyle = semantic.Style{"font-weight": "500"}
		p.Items[0].Class = "item-class"
		p.Items[0].Style = semantic.Style{"background-color": "rgb(245, 245, 245)"}
		p.Items[0].LabelStyle = semantic.Style{"color": "rgb(128, 0, 128)"}
		p.Items[0].ContentStyle = semantic.Style{"font-weight": "600"}
		p.Items[0].ClassNames = semantic.ClassNames{"label": "item-label", "content": "item-content"}
		p.Items[0].Styles = semantic.Styles{"label": {"color": "rgb(0, 128, 0)"}, "content": {"font-weight": "700"}}
	default:
		if !strings.HasPrefix(profile, "region-") {
			panic("descriptions audit: unknown profile " + profile)
		}
		p.Column = 3
		p.Bordered = true
		draft := input.New(input.Props{ID: p.ID + "-draft", Key: key.String("description-draft"), DefaultValue: option.Some("draft"), Style: semantic.Style{"width": "92px"}, Attrs: templ.Attributes{"aria-label": "Description draft"}})
		model := input.New(input.Props{ID: p.ID + "-bound", Key: key.String("description-bound"), Bind: state.Bind(bound), Style: semantic.Style{"width": "92px"}, Attrs: templ.Attributes{"aria-label": "Description model"}})
		p.Items = []descriptions.Item{{Key: key.String("a"), Label: nodes.Text("Editor"), Content: nodes.View(element.HTML("span")(templ.Attributes{"data-description-editor": "true"}, antgo.Group(draft, model)))}, descriptionsAuditItem("b", nil), descriptionsAuditItem("c", nil)}
		if version != "initial" {
			p.Title = nodes.Text("Updated details")
			p.Items[1], p.Items[2] = p.Items[2], p.Items[1]
		}
		if version == "fail" {
			p.Items = append(p.Items, descriptions.Item{Key: key.String("alert"), Label: nodes.Text("New resource"), Content: nodes.View(alert.New(alert.Props{ID: p.ID + "-new-alert", Type: alert.Info, Title: nodes.Text("Rejected new resource"), ShowIcon: option.Some(false)}))})
		}
	}
	return p
}

func descriptionsAuditBody(profile, version string, bound state.Ref[string]) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := descriptionsAuditProps(profile, version, bound)
		renders := 0
		original := p.Items[0].Content
		if original.Kind() == "view" {
			p.Items[0].Content = nodes.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				renders++
				return original.Component().Render(ctx, w)
			}))
		}
		provider := config.Props{ID: "descriptions-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "descriptions-audit"}}}
		if profile == "rtl" {
			provider.Direction = config.RTL
			provider.ComponentSize = config.Medium
		}
		if profile == "semantic" {
			provider.ComponentSize = config.Medium
			provider.Descriptions = &semantic.Config{Class: "provider-root", ClassNames: semantic.ClassNames{"header": "provider-header"}, Styles: semantic.Styles{"label": {"color": "rgb(255, 165, 0)"}}}
		}
		body := config.Provider(provider, descriptions.New(p))
		if err := element.New("div", element.Props{Style: semantic.Style{"width": "720px", "max-width": "100%"}, Attrs: templ.Attributes{"data-description-version": version}}, body).Render(ctx, w); err != nil {
			return err
		}
		if err := element.HTML("output")(templ.Attributes{"id": p.ID + "-renders"}, antgo.Text(fmt.Sprint(renders))).Render(ctx, w); err != nil {
			return err
		}
		if strings.HasPrefix(profile, "region-") {
			return input.New(input.Props{ID: p.ID + "-mirror", Bind: state.Bind(bound), ReadOnly: true, Style: semantic.Style{"width": "92px"}}).Render(ctx, w)
		}
		return nil
	})
}

// DescriptionsAudit is selected by the docs route; only the requested scenario
// is rendered. All inputs are independently mirrored by the locked native test.
func DescriptionsAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	profiles := []string{"basic", "bordered", "vertical", "vertical-bordered", "responsive", "rtl", "semantic", "region-cr", "region-ff"}
	result := make([]Scenario, 0, len(profiles))
	for _, profile := range profiles {
		bound := state.New("descriptions-"+profile+"-model", "bound")
		body := descriptionsAuditBody(profile, "initial", bound)
		if profile == "responsive" {
			body = antgo.Group(body, themeButton("descriptions-screen-xl", "XL 1500px", config.SetToken(config.TokenTarget{Scope: "descriptions-responsive-scope", Name: "screenXL"}, 1500)))
		}
		if strings.HasPrefix(profile, "region-") {
			region := "descriptions-" + profile + "-region"
			children := []templ.Component{antgo.Region(region, body)}
			for _, version := range []string{"refresh", "fail"} {
				endpoint, err := event.NewEndpoint[button.Click]("/actions/descriptions/"+profile+"/"+version, func(context.Context, button.Click) (event.Result, error) {
					response := event.Result{Fragments: []event.Fragment{event.Replace(region, descriptionsAuditBody(profile, version, bound))}}
					if version == "fail" {
						response.Commands = []event.Command{event.Send(state.Set(bound, "rejected-model"))}
					}
					return response, nil
				}, event.WithRegions(region))
				if err != nil {
					return nil, err
				}
				mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
				children = append(children, button.New(button.Props{ID: "descriptions-" + profile + "-" + version, OnClick: endpoint.Binding()}, antgo.Text(version)))
			}
			body = antgo.Group(children...)
		}
		result = append(result, Scenario{ID: "descriptions-" + profile + "-demo", Title: profile, Description: "Locked native Descriptions layout and content ownership audit", Content: body, Wide: true})
	}
	return result, nil
}
