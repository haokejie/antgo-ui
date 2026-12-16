package demos

import (
	"context"
	"fmt"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

type paginationAuditEvents struct {
	change, size event.Binding[pagination.Change]
}

func paginationAuditCallbacks(mux *http.ServeMux, app *antgo.App, profile string) (paginationAuditEvents, error) {
	bindings := []event.Binding[pagination.Change]{}
	for _, name := range []string{"change", "size"} {
		endpoint, err := event.NewEndpoint[pagination.Change]("/events/pagination/"+profile+"/"+name, func(context.Context, pagination.Change) (event.Result, error) { return event.Result{}, nil })
		if err != nil {
			return paginationAuditEvents{}, err
		}
		mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
		bindings = append(bindings, endpoint.Binding())
	}
	return paginationAuditEvents{bindings[0], bindings[1]}, nil
}

func paginationAuditModel(e paginationAuditEvents, current, size state.Ref[float64], refreshed bool) templ.Component {
	total, version := 245.0, "initial"
	options := []any{10, 20, 50}
	if refreshed {
		total, version = 65, "refresh"
		options = []any{50, 20, 10}
	}
	return antgo.Group(
		pagination.New(pagination.Props{ID: "pagination-model", Key: key.String("pager"), Bind: state.Bind(current), PageSizeBind: state.Bind(size), Total: total, ShowSizeChanger: true, PageSizeOptions: options, OnChange: e.change, OnShowSizeChange: e.size, Attrs: templ.Attributes{"data-testid": "pagination-model", "data-version": version}}),
		input.New(input.Props{ID: "pagination-model-draft", Key: key.String("draft"), DefaultValue: option.Some("draft"), Style: semantic.Style{"width": "140px"}}),
	)
}

// PaginationAudit 对照真实翻页、尺寸选择、键盘输入及显式 Go Query renderer。
func PaginationAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	result := []Scenario{}
	for _, profile := range []string{"basic", "model", "keyboard", "renderer"} {
		e, err := paginationAuditCallbacks(mux, app, profile)
		if err != nil {
			return nil, err
		}
		var body templ.Component
		switch profile {
		case "basic":
			body = antgo.Group(
				pagination.New(pagination.Props{ID: "pagination-basic", Attrs: templ.Attributes{"data-testid": "pagination-basic"}, Total: 240, DefaultCurrent: option.Some(6.0), ShowSizeChanger: false, OnChange: e.change, ClassNames: semantic.ClassNames{"root": "local-root", "item": "local-item"}, Styles: semantic.Styles{"root": {"letter-spacing": "0.2px"}, "item": {"border-radius": "6px"}}}),
				pagination.New(pagination.Props{ID: "pagination-locked", Attrs: templ.Attributes{"data-testid": "pagination-locked"}, Total: 90, Current: option.Some(4.0), ShowSizeChanger: false, Size: config.Small, OnChange: e.change}),
			)
		case "model":
			current, size := state.New("pagination-current", 2.0), state.New("pagination-size", 10.0)
			refresh, err := event.NewEndpoint[button.Click]("/actions/pagination/model/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("pagination-model-region", paginationAuditModel(e, current, size, true))}}, nil
			}, event.WithRegions("pagination-model-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			body = antgo.Group(antgo.Region("pagination-model-region", paginationAuditModel(e, current, size, false)), button.New(button.Props{ID: "pagination-model-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")))
		case "keyboard":
			body = antgo.Group(
				pagination.New(pagination.Props{ID: "pagination-quick", Attrs: templ.Attributes{"data-testid": "pagination-quick"}, Total: 150, DefaultCurrent: option.Some(3.0), ShowSizeChanger: false, ShowQuickJumper: pagination.QuickJumperConfig{GoButton: content.Text("Go")}, OnChange: e.change}),
				pagination.New(pagination.Props{ID: "pagination-simple", Attrs: templ.Attributes{"data-testid": "pagination-simple"}, Total: 150, DefaultCurrent: option.Some(2.0), Simple: true, ShowSizeChanger: false, OnChange: e.change}),
			)
		case "renderer":
			r, err := pagination.NewRenderer("/queries/pagination/renderer", pagination.Props{Ref: pagination.NewRef("pagination-renderer"), Attrs: templ.Attributes{"data-testid": "pagination-renderer"}, Key: key.String("renderer"), Total: 95, ShowSizeChanger: false, OnChange: e.change}, pagination.RendererConfig{
				Version: "pagination-audit-v1",
				ItemRender: func(_ context.Context, info pagination.ItemRenderInfo) (content.Node, error) {
					if info.Type != pagination.Page {
						return info.Original, nil
					}
					return content.View(element.HTML("a")(templ.Attributes{"rel": "nofollow"}, element.New("span", element.Props{Class: "render-page"}, antgo.Text(fmt.Sprint(info.Page))))), nil
				},
				ShowTotal: func(_ context.Context, info pagination.TotalInfo) (content.Node, error) {
					return content.View(antgo.Group(element.New("span", element.Props{Class: "render-range"}, antgo.Text(fmt.Sprintf("%g-%g / %g", info.Range[0], info.Range[1], info.Total))), input.New(input.Props{ID: "pagination-renderer-input", Key: key.String("renderer-draft"), DefaultValue: option.Some("Go draft"), Style: semantic.Style{"width": "90px"}}))), nil
				},
			})
			if err != nil {
				return nil, err
			}
			mux.Handle(r.Path(), app.EventHandler(r))
			remove, err := event.NewEndpoint[button.Click]("/actions/pagination/renderer/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("pagination-renderer-region", antgo.Text("removed"))}}, nil
			}, event.WithRegions("pagination-renderer-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(remove.Path(), app.EventHandler(remove))
			body = antgo.Group(antgo.Region("pagination-renderer-region", r.Pagination()), button.New(button.Props{ID: "pagination-renderer-remove", OnClick: remove.Binding()}, antgo.Text("Remove")))
		}
		provider := config.Props{ID: "pagination-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "pagination-audit"}}}
		if profile == "keyboard" {
			provider.Direction = config.RTL
		}
		result = append(result, Scenario{ID: "pagination-" + profile + "-demo", Title: profile, Description: "Pagination native input, Select and Go renderer", Content: config.Provider(provider, element.New("div", element.Props{ID: "pagination-audit-host", Style: semantic.Style{"position": "relative", "display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "24px", "width": "720px"}}, body)), Wide: true})
	}
	return result, nil
}
