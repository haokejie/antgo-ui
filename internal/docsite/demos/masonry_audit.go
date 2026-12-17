package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/masonry"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"github.com/haokejie/antgo-ui/value"
	"net/http"

	"github.com/a-h/templ"
)

type masonryAuditData struct {
	Label   string `json:"label"`
	Height  int    `json:"height"`
	Kind    string `json:"kind"`
	Payload struct {
		Order int `json:"order"`
	} `json:"payload"`
}

func masonryAuditItems(profile string) []masonry.Item[masonryAuditData] {
	heights := []int{100, 72, 116, 64, 90, 60}
	labels := []string{}
	if profile == "layout" {
		heights = []int{88, 56, 42, 42, 72, 64}
		labels = []string{"Zero key", "Pinned", "Zero child", "False child", "Null child", "Fresh height"}
	}
	items := make([]masonry.Item[masonryAuditData], len(heights))
	for i, height := range heights {
		data := masonryAuditData{Label: fmt.Sprintf("Record %02d", i+1), Height: height, Kind: "plain"}
		data.Payload.Order = i
		items[i] = masonry.Item[masonryAuditData]{Key: key.String(fmt.Sprintf("item-%d", i)), Data: data}
		if profile == "renderer" && i == 1 {
			items[i].Data.Kind = "input"
		}
		if profile == "layout" {
			items[i].Data.Label = labels[i]
			items[i].Key = key.String([]string{"0", "pinned", "zero", "false", "null", "grow"}[i])
			if i == 0 {
				items[i].Key = key.Int(0)
			}
			if i == 1 {
				items[i].Column, items[i].Height = option.Some(2.0), option.Some(999.0)
			}
			if i == 5 {
				items[i].Data.Kind = "grow"
			}
		}
	}
	return items
}

func masonryAuditTile(profile string, data masonryAuditData, index int, column float64, grown bool, grow event.Binding[event.DOMEvent]) templ.Component {
	id := fmt.Sprintf("masonry-%s-item-%d-content", profile, data.Payload.Order)
	label, height := data.Label, data.Height
	if profile == "renderer" {
		label = fmt.Sprintf("%s · index %d · column %g", label, index, column)
	}
	if grown {
		height += 40
	}
	children := []templ.Component{element.HTML("span")(templ.Attributes{"id": id + "-label", "data-masonry-label": ""}, antgo.Text(label))}
	if data.Kind == "input" {
		children = append(children, input.New(input.Props{ID: "masonry-renderer-draft", Key: key.String("masonry-renderer-draft"), DefaultValue: option.Some("Go draft"), Attrs: templ.Attributes{"aria-label": "Masonry draft"}, Style: semantic.Style{"width": "130px"}}))
	}
	if data.Kind == "grow" {
		text := "Grow"
		if grown {
			text = "Grown"
		}
		children = append(children, element.New("button", element.Props{ID: "masonry-layout-grow", Attrs: templ.Attributes{"type": "button"}, Events: event.DOMEvents{{Type: "click", Binding: grow}}}, antgo.Text(text)))
	}
	return element.New("div", element.Props{ID: id, Style: semantic.Style{"height": fmt.Sprintf("%dpx", height), "box-sizing": "border-box", "padding": "8px", "border": "1px solid rgb(190, 200, 210)", "background": "rgb(245, 248, 250)"}}, children...)
}

// MasonryAudit 比较真实测量、响应列与显式 Go Renderer 的内容边界。
func MasonryAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"layout", "responsive", "renderer", "motion"} {
		profile := profile
		layout, err := event.NewEndpoint[[]value.Value]("/events/masonry/"+profile+"/layout", func(context.Context, []value.Value) (event.Result, error) { return event.Result{}, nil })
		if err != nil {
			return nil, err
		}
		mux.Handle(layout.Path(), app.EventHandler(layout))
		props := masonry.Props[masonryAuditData]{ID: "masonry-" + profile, Key: key.String("masonry-" + profile), Items: masonryAuditItems(profile), Class: "masonry-audit-" + profile, RootClass: "caller-masonry-root", Columns: 3, Gutter: [2]any{12, 16}, Fresh: true, Style: semantic.Style{"width": "600px", "max-width": "100%"}, ClassNames: semantic.ClassNames{"item": "local-masonry-item"}, Styles: semantic.Styles{"item": {"font-weight": "400"}}, OnLayoutChange: layout.Binding()}
		provider := config.Props{ID: "masonry-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "masonry-audit"}}, Masonry: &semantic.Config{ClassNames: semantic.ClassNames{"root": "provider-masonry", "item": "provider-masonry-item"}, Styles: semantic.Styles{"root": {"letter-spacing": "0.2px"}, "item": {"color": "rgb(45, 60, 75)"}}}}
		var body templ.Component
		if profile == "renderer" {
			props.Ref = masonry.NewRef(props.ID)
			props.Columns = map[string]float64{"xs": 1, "sm": 2, "md": 3}
			r, e := masonry.NewRenderer("/queries/masonry/renderer", props, masonry.RendererConfig[masonryAuditData]{Version: "masonry-audit-v1", ItemRender: func(_ context.Context, info masonry.ItemInfo[masonryAuditData]) (content.Node, error) {
				return content.View(masonryAuditTile(profile, info.Data, info.Index, info.Column, false, event.Binding[event.DOMEvent]{})), nil
			}})
			if e != nil {
				return nil, e
			}
			mux.Handle(r.Path(), app.EventHandler(r))
			sibling, e := event.NewEndpoint[button.Click]("/actions/masonry/renderer/sibling", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("masonry-renderer-sibling-region", element.HTML("div")(templ.Attributes{"id": "masonry-renderer-revision"}, antgo.Text("1")))}}, nil
			}, event.WithRegions("masonry-renderer-sibling-region"))
			if e != nil {
				return nil, e
			}
			mux.Handle(sibling.Path(), app.EventHandler(sibling))
			remove, e := event.NewEndpoint[button.Click]("/actions/masonry/renderer/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("masonry-renderer-parent", element.HTML("div")(templ.Attributes{"id": "masonry-renderer-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("masonry-renderer-parent"))
			if e != nil {
				return nil, e
			}
			mux.Handle(remove.Path(), app.EventHandler(remove))
			body = antgo.Group(antgo.Region("masonry-renderer-parent", r.Masonry()), button.New(button.Props{ID: "masonry-renderer-sibling", OnClick: sibling.Binding()}, antgo.Text("Update sibling")), antgo.Region("masonry-renderer-sibling-region", element.HTML("div")(templ.Attributes{"id": "masonry-renderer-revision"}, antgo.Text("0"))), button.New(button.Props{ID: "masonry-renderer-remove", OnClick: remove.Binding()}, antgo.Text("Remove")))
		} else {
			var grow event.Binding[event.DOMEvent]
			if profile == "layout" {
				endpoint, e := event.NewEndpoint[event.DOMEvent]("/actions/masonry/layout/grow", func(context.Context, event.DOMEvent) (event.Result, error) {
					return event.Result{Fragments: []event.Fragment{event.Replace("masonry-layout-grow-region", masonryAuditTile(profile, props.Items[5].Data, 5, 0, true, grow))}}, nil
				}, event.WithRegions("masonry-layout-grow-region"))
				if e != nil {
					return nil, e
				}
				grow = endpoint.Binding()
				mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
			} else if profile == "motion" {
				props.Columns = map[string]float64{"xs": 1, "md": 3}
			} else {
				provider.Direction = config.RTL
				props.Columns = map[string]float64{"xs": 1, "sm": 2, "md": 3, "xl": 4}
				props.Gutter = [2]any{map[string]float64{"xs": 8, "md": 16}, map[string]float64{"xs": 10, "md": 20}}
			}
			for i := range props.Items {
				child := masonryAuditTile(profile, props.Items[i].Data, i, 0, false, grow)
				if profile == "layout" {
					switch i {
					case 2:
						props.Items[i].Children = content.Number(0)
						continue
					case 3:
						props.Items[i].Children = content.Bool(false)
						continue
					case 4:
						props.Items[i].Children = content.Null()
						continue
					case 5:
						child = antgo.Region("masonry-layout-grow-region", child)
					}
				}
				props.Items[i].Children = content.View(child)
			}
			body = masonry.New(props)
			if profile == "responsive" {
				body = antgo.Group(body, themeButton("masonry-screen-xl", "XL 1500px", config.SetToken(config.TokenTarget{Scope: provider.ID, Name: "screenXL"}, 1500)))
			}
			if profile == "motion" {
				nodes := []templ.Component{antgo.Region("masonry-motion-region", body)}
				for _, action := range []string{"refresh", "remove", "remove-pair"} {
					endpoint, e := event.NewEndpoint[button.Click]("/actions/masonry/motion/"+action, func(context.Context, button.Click) (event.Result, error) {
						next := props
						switch action {
						case "remove":
							next.Items = props.Items[1:]
						case "remove-pair":
							next.Items = props.Items[2:]
						}
						return event.Result{Fragments: []event.Fragment{event.Replace("masonry-motion-region", masonry.New(next))}}, nil
					}, event.WithRegions("masonry-motion-region"))
					if e != nil {
						return nil, e
					}
					mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
					nodes = append(nodes, button.New(button.Props{ID: "masonry-motion-" + action, OnClick: endpoint.Binding()}, antgo.Text(action)))
				}
				body = antgo.Group(nodes...)
			}
		}
		scenes = append(scenes, Scenario{ID: "masonry-" + profile + "-demo", Title: profile, Description: "Native Masonry " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "masonry-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "24px", "width": "600px", "max-width": "100%"}}, body))})
	}
	return scenes, nil
}
