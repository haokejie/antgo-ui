package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/list"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/components/steps"
	"github.com/haokejie/antgo-ui/components/timeline"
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

	"github.com/a-h/templ"
)

type listAuditRecord struct {
	Key   string `json:"key"`
	Label string `json:"label"`
}

func listAuditRecords(count int) []listAuditRecord {
	out := make([]listAuditRecord, count)
	for i := range out {
		out[i] = listAuditRecord{Key: fmt.Sprintf("row-%d", i), Label: fmt.Sprintf("Record %02d", i+1)}
	}
	return out
}

func listAuditItem(layout string, item listAuditRecord, index int) templ.Component {
	id := "list-" + layout + "-" + item.Key
	props := list.ItemProps{ID: id, Attrs: templ.Attributes{"data-testid": id}, Actions: []content.Node{
		content.View(element.HTML("a")(templ.Attributes{"id": id + "-link", "href": "#list-" + item.Key}, antgo.Text("Details"))), content.Number(0), content.Bool(false),
	}, Extra: content.Text("Extra"), ClassNames: semantic.ClassNames{"actions": "local-actions"}, Styles: semantic.Styles{"actions": {"letter-spacing": "0.1px"}}}
	if layout == "vertical" {
		props.Extra = content.Number(0)
		props.Styles["extra"] = semantic.Style{"width": "64px"}
	}
	if index == 1 {
		if layout == "vertical" {
			props.Extra = content.Bool(false)
		}
		return list.Item(props, list.Meta(list.MetaProps{ID: id + "-meta", Avatar: content.Number(0), Title: content.Number(0), Description: content.Bool(false)}))
	}
	if index == 2 {
		return list.Item(props, list.Value(content.Text("scalar ")), element.HTML("span")(templ.Attributes{"id": id + "-body"}, antgo.Text("body")))
	}
	return list.Item(props, list.Meta(list.MetaProps{ID: id + "-meta", Avatar: content.Text("L"), Title: content.Text(item.Label), Description: content.Text("Description")}))
}

func listAuditRenderer(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	current, size := state.New("list-render-current", 1.0), state.New("list-render-size", 3.0)
	callback, err := event.NewEndpoint[pagination.Change]("/events/list/renderer/change", func(context.Context, pagination.Change) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return nil, err
	}
	mux.Handle(callback.Path(), app.EventHandler(callback))
	r, err := list.NewRenderer("/queries/list/renderer", list.Props[listAuditRecord]{
		Ref: list.NewRef("list-render"), Key: key.String("list-render"), Attrs: templ.Attributes{"data-testid": "list-render"}, DataSource: listAuditRecords(8), RowKey: "key", Bordered: true, Style: semantic.Style{"width": "520px", "max-width": "100%"},
		Header:     content.View(input.New(input.Props{ID: "list-render-draft", Key: key.String("list-render-draft"), DefaultValue: option.Some("Go draft"), Attrs: templ.Attributes{"aria-label": "List header draft"}, Style: semantic.Style{"width": "130px"}})),
		Pagination: &list.PaginationConfig{Position: list.Both, Props: pagination.Props{Bind: state.Bind(current), PageSizeBind: state.Bind(size), ShowSizeChanger: false, OnChange: callback.Binding(), Attrs: templ.Attributes{"data-testid": "list-render-pagination"}}},
	}, list.RendererConfig[listAuditRecord]{Version: "list-audit-v1", RenderItem: func(_ context.Context, item listAuditRecord, index int) (templ.Component, error) {
		id := "list-render-item-" + item.Key
		return list.Item(list.ItemProps{ID: id, Key: key.String(item.Key), Attrs: templ.Attributes{"data-testid": id, "data-render-index": fmt.Sprint(index)}}, list.Value(content.Text(fmt.Sprintf("%s · index %d", item.Label, index)))), nil
	}})
	if err != nil {
		return nil, err
	}
	mux.Handle(r.Path(), app.EventHandler(r))
	remove, err := event.NewEndpoint[button.Click]("/actions/list/renderer/remove", func(context.Context, button.Click) (event.Result, error) {
		return event.Result{Fragments: []event.Fragment{event.Replace("list-render-parent", element.HTML("div")(templ.Attributes{"id": "list-render-removed"}, antgo.Text("Removed")))}}, nil
	}, event.WithRegions("list-render-parent"))
	if err != nil {
		return nil, err
	}
	mux.Handle(remove.Path(), app.EventHandler(remove))
	return antgo.Group(antgo.Region("list-render-parent", r.List()),
		button.New(button.Props{ID: "list-render-set", OnClick: event.Do[button.Click](state.Set(current, 1.0))}, antgo.Text("Set page 1")),
		button.New(button.Props{ID: "list-render-remove", OnClick: remove.Binding()}, antgo.Text("Remove"))), nil
}

// ListAudit keeps the deprecated List's native content, responsive Grid and explicit Go renderer separate.
func ListAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"content", "grid", "renderer", "zero", "breakpoints"} {
		provider := config.Props{ID: "list-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "list-audit"}}}
		var body templ.Component
		switch profile {
		case "content":
			provider.Direction = config.RTL
			provider.List = &config.ListConfig{Class: "provider-list", Style: semantic.Style{"letter-spacing": "0.2px"}, Item: &semantic.Config{ClassNames: semantic.ClassNames{"actions": "provider-actions", "extra": "provider-extra"}, Styles: semantic.Styles{"actions": {"color": "rgb(90, 60, 130)"}, "extra": {"color": "rgb(70, 100, 120)"}}}}
			roots := []templ.Component{}
			for _, layout := range []string{"horizontal", "vertical"} {
				layout := layout
				roots = append(roots, list.New(list.Props[listAuditRecord]{ID: "list-" + layout, Attrs: templ.Attributes{"data-testid": "list-" + layout}, Class: "local-list", DataSource: listAuditRecords(3), RowKey: "key", ItemLayout: list.Layout(layout), Size: list.Small, Bordered: true, Header: content.Number(0), Footer: content.Number(0), Extra: content.Number(0), Style: semantic.Style{"width": "520px", "max-width": "100%"}, RenderItem: func(item listAuditRecord, index int) templ.Component { return listAuditItem(layout, item, index) }}))
			}
			body = antgo.Group(roots...)
		case "grid":
			body = antgo.Group(
				list.New(list.Props[listAuditRecord]{ID: "list-grid", Attrs: templ.Attributes{"data-testid": "list-grid"}, DataSource: listAuditRecords(4), RowKey: "key", Grid: &list.GridConfig{Column: 3, XS: option.Some(1.0), SM: option.Some(2.0), MD: option.Some(3.0), LG: option.Some(4.0), Gutter: [2]any{16, 20}}, Style: semantic.Style{"width": "520px", "max-width": "100%"}, RenderItem: func(item listAuditRecord, index int) templ.Component {
					id := "list-grid-item-" + item.Key
					return list.Item(list.ItemProps{Attrs: templ.Attributes{"data-testid": id}, Style: semantic.Style{"padding": "8px", "border": "1px solid rgb(217, 217, 217)"}, ColStyle: semantic.Style{"min-width": "0"}}, list.Value(content.Text(item.Label)))
				}}),
				list.New(list.Props[string]{ID: "list-empty", Attrs: templ.Attributes{"data-testid": "list-empty"}, Bordered: true, Locale: &list.Locale{EmptyText: content.Text("No records")}, Style: semantic.Style{"width": "520px", "max-width": "100%"}}),
				list.New(list.Props[string]{ID: "list-loading", Attrs: templ.Attributes{"data-testid": "list-loading"}, Loading: true, Style: semantic.Style{"width": "520px", "max-width": "100%"}}),
			)
		case "breakpoints":
			const region = "list-breakpoints-region"
			group := func() templ.Component {
				return antgo.Group(
					pagination.New(pagination.Props{ID: "list-screen-pagination", Key: key.String("pagination"), Responsive: true, Total: 40}),
					steps.New(steps.Props{ID: "list-screen-steps", Key: key.String("steps"), Items: []steps.Item{{Title: content.Text("First")}, {Title: content.Text("Second")}}}),
					timeline.New(timeline.Props{ID: "list-screen-timeline", Key: key.String("timeline"), Orientation: timeline.Horizontal, Items: []timeline.Item{{Content: content.Text("First")}, {Content: content.Text("Second")}}}),
					list.New(list.Props[string]{ID: "list-screen-grid", Key: key.String("list"), DataSource: []string{"A", "B"}, Grid: &list.GridConfig{Column: 3, XS: option.Some(1.0), SM: option.Some(2.0)}, RenderItem: func(value string, _ int) templ.Component {
						return list.Item(list.ItemProps{}, list.Value(content.Text(value)))
					}}),
				)
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/list/breakpoints/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(region, group())}}, nil
			}, event.WithRegions(region))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			next := theme.Config{CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "list-new-breakpoints"}, Token: theme.Token{"screenXSMax": 499, "screenSMMin": 500, "screenSM": 500}}
			body = antgo.Group(antgo.Region(region, group()),
				button.New(button.Props{ID: "list-screen-theme", OnClick: event.Do[button.Click](config.SetTheme(provider.ID, next))}, antgo.Text("Change breakpoints")),
				button.New(button.Props{ID: "list-screen-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")))
		case "zero":
			changed, err := event.NewEndpoint[pagination.Change]("/events/list/zero/change", func(context.Context, pagination.Change) (event.Result, error) { return event.Result{}, nil })
			if err != nil {
				return nil, err
			}
			mux.Handle(changed.Path(), app.EventHandler(changed))
			body = list.New(list.Props[string]{ID: "list-zero", Attrs: templ.Attributes{"data-testid": "list-zero"}, DataSource: []string{"first", "second"},
				Pagination: &list.PaginationConfig{Total: option.Some(0.0), Props: pagination.Props{
					Current: option.Some(2.0), PageSize: option.Some(0.0), Simple: true, ShowSizeChanger: false, OnChange: changed.Binding(),
				}},
				RenderItem: func(value string, _ int) templ.Component {
					return list.Item(list.ItemProps{}, list.Value(content.Text(value)))
				},
			})
		case "renderer":
			var err error
			body, err = listAuditRenderer(mux, app)
			if err != nil {
				return nil, err
			}
		}
		scenes = append(scenes, Scenario{ID: "list-" + profile + "-demo", Title: profile, Description: "Native deprecated List " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "list-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "24px", "width": "600px", "max-width": "100%"}}, body))})
	}
	return scenes, nil
}
