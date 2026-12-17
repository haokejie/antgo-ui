package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/autocomplete"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"net/http"
	"strings"

	"github.com/a-h/templ"
)

func autocompleteAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/autocomplete/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func autocompleteAuditOptions() []autocomplete.Option {
	return []autocomplete.Option{{Value: "Alpha", Label: content.Text("Alpha label")}, {Value: "Beta", Label: content.Text("Beta label")}, {Value: "Disabled", Label: content.Text("Disabled label"), Disabled: true}}
}

func autocompleteAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string) (autocomplete.Props[*string], error) {
	changed, err := autocompleteAuditEndpoint[autocomplete.Change[*string]](mux, app, profile, id+"/change")
	if err != nil {
		return autocomplete.Props[*string]{}, err
	}
	selected, err := autocompleteAuditEndpoint[autocomplete.Selection](mux, app, profile, id+"/select")
	if err != nil {
		return autocomplete.Props[*string]{}, err
	}
	searched, err := autocompleteAuditEndpoint[autocomplete.SearchChange](mux, app, profile, id+"/search")
	if err != nil {
		return autocomplete.Props[*string]{}, err
	}
	cleared, err := autocompleteAuditEndpoint[autocomplete.Clear](mux, app, profile, id+"/clear")
	if err != nil {
		return autocomplete.Props[*string]{}, err
	}
	return autocomplete.Props[*string]{Ref: autocomplete.NewRef(id), Key: key.String(id), Options: autocompleteAuditOptions(), Placeholder: "Type or choose", Virtual: option.Some(false), Style: semantic.Style{"width": "320px", "max-width": "100%"}, OnChange: changed, OnSelect: selected, OnSearch: searched, OnClear: cleared}, nil
}

func autocompleteAuditWrap(id string, child templ.Component) templ.Component {
	return element.New("div", element.Props{Attrs: templ.Attributes{"data-audit-ac": id}, Style: semantic.Style{"width": "320px", "max-width": "100%"}}, child)
}

type autocompleteAuditQuery struct {
	Text *string `json:"text"`
}
type autocompleteAuditFormValues struct {
	Queries []autocompleteAuditQuery `json:"queries"`
}

func AutoCompleteAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"free", "keyboard", "custom", "form-region", "legacy"} {
		provider := config.Props{ID: "autocomplete-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "autocomplete-audit"}}}
		children := []templ.Component{}
		switch profile {
		case "legacy":
			children = append(children, autocompletePartsAudit())
		case "free":
			for _, id := range []string{"ac-free", "ac-filtered", "ac-controlled", "ac-isolated", "ac-object", "ac-empty", "ac-empty-content", "ac-provider-clear"} {
				p, err := autocompleteAuditProps(mux, app, profile, id)
				if err != nil {
					return nil, err
				}
				switch id {
				case "ac-free":
					p.Bind, p.AllowClear = state.Bind(state.New[*string](id+"-value", nil)), true
				case "ac-filtered":
					p.ShowSearch = autocomplete.SearchConfig{FilterOption: expr.Call("includes", expr.Lower(expr.String(expr.Get(expr.Get(expr.Value(), expr.Literal("option")), expr.Literal("label")))), expr.Lower(expr.Get(expr.Value(), expr.Literal("inputValue"))))}
				case "ac-controlled":
					p.Value = option.Some(autocompleteNormalString("held"))
				case "ac-isolated", "ac-provider-clear":
					p.DefaultValue = option.Some(autocompleteNormalString("Alpha"))
				case "ac-object":
					p.DefaultValue, p.AllowClear = option.Some(autocompleteNormalString("Alpha")), autocomplete.ClearOptions{}
				case "ac-empty", "ac-empty-content":
					p.Options, p.Open = []autocomplete.Option{}, option.Some(true)
					if id == "ac-empty-content" {
						p.NotFoundContent = content.Text("Nothing found")
					}
				}
				node := autocomplete.New(p)
				if id == "ac-provider-clear" {
					node = config.Provider(config.Props{AutoComplete: &config.AutoCompleteConfig{AllowClear: config.SelectClearOptions{ClearIcon: content.Text("CLR"), Label: option.Some("Reset entry"), TabIndex: option.Some(-1)}}}, node)
				}
				children = append(children, autocompleteAuditWrap(id, node))
			}
			provider.Select = &config.SelectConfig{AllowClear: true}
		case "keyboard":
			for _, id := range []string{"ac-backfill", "ac-no-backfill"} {
				p, err := autocompleteAuditProps(mux, app, profile, id)
				if err != nil {
					return nil, err
				}
				p.Backfill = id == "ac-backfill"
				children = append(children, autocompleteAuditWrap(id, autocomplete.New(p)))
			}
		case "custom":
			provider.Direction = config.RTL
			names := semantic.ClassNames{}
			for _, part := range []string{"root", "prefix", "input", "placeholder", "content", "clear", "popup.root", "popup.list", "popup.listItem"} {
				names[part] = "ac-provider-" + strings.ReplaceAll(part, ".", "-")
			}
			provider.Select = &config.SelectConfig{Config: semantic.Config{ClassNames: names, Styles: semantic.Styles{"root": {"letter-spacing": "0.2px"}, "popup.listItem": {"font-weight": "500"}}}}
			for _, id := range []string{"ac-custom-input", "ac-custom-area", "ac-custom-owned"} {
				p, err := autocompleteAuditProps(mux, app, profile, id)
				if err != nil {
					return nil, err
				}
				childChange, err := autocompleteAuditEndpoint[input.Change](mux, app, profile, id+"/child-change")
				if err != nil {
					return nil, err
				}
				var child templ.Component
				if id == "ac-custom-area" {
					child = input.TextArea(input.TextAreaProps{ID: "own-area", Rows: option.Some(2), Placeholder: "Child area", OnChange: childChange})
				} else {
					props := input.Props{ID: "own-input", Prefix: content.Text("P"), Placeholder: "Child input", OnChange: childChange}
					if id == "ac-custom-owned" {
						props.ID, props.Value, props.Disabled = "own-controlled", option.Some("child-owned"), option.Some(false)
						p.DefaultValue, p.Disabled = option.Some(autocompleteNormalString("parent-value")), option.Some(true)
					}
					child = input.New(props)
				}
				p.ClassNames, p.Styles = semantic.ClassNames{"input": "ac-local-input", "popup.root": "ac-local-popup"}, semantic.Styles{"input": {"letter-spacing": "0.4px"}}
				children = append(children, autocompleteAuditWrap(id, autocomplete.New(p, child)))
				if id == "ac-custom-input" {
					children = append(children, button.New(button.Props{ID: "ac-custom-focus", OnClick: event.Do[button.Click](p.Ref.Focus())}, antgo.Text("Focus")), button.New(button.Props{ID: "ac-custom-blur", OnClick: event.Do[button.Click](p.Ref.Blur())}, antgo.Text("Blur")))
				}
			}
		case "form-region":
			p, err := autocompleteAuditProps(mux, app, profile, "ac-form")
			if err != nil {
				return nil, err
			}
			changed, err := autocompleteAuditEndpoint[form.ValuesChange](mux, app, profile, "values")
			if err != nil {
				return nil, err
			}
			finish, err := event.NewEndpoint[form.Submit[autocompleteAuditFormValues]]("/events/autocomplete/form-region/finish", func(_ context.Context, data form.Submit[autocompleteAuditFormValues]) (event.Result, error) {
				if len(data.Values.Queries) != 1 || data.Values.Queries[0].Text == nil || *data.Values.Queries[0].Text != "Alpha" {
					return event.Result{}, fmt.Errorf("autocomplete audit: typed query differs: %+v", data.Values)
				}
				return event.Result{}, nil
			})
			if err != nil {
				return nil, err
			}
			mux.Handle(finish.Path(), app.EventHandler(finish))
			ref := form.NewRef("ac-form-owner", option.Some(autocompleteAuditFormValues{Queries: []autocompleteAuditQuery{{Text: autocompleteNormalString("")}}}))
			body := func(revision string) templ.Component {
				return antgo.Group(element.New("span", element.Props{ID: "ac-form-revision"}, antgo.Text(revision)), form.New(form.Props[autocompleteAuditFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding(), OnValuesChange: changed}, autocompleteAuditWrap("ac-form", form.Item(form.ItemProps{Name: form.Path("queries", 0, "text"), Label: "Query", NormalizeExpr: expr.Trim(expr.Value())}, autocomplete.New(p))), button.New(button.Props{ID: "ac-form-submit", HTMLType: button.Submit}, antgo.Text("Submit")), button.New(button.Props{ID: "ac-form-reset", HTMLType: button.Reset}, antgo.Text("Reset"))))
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/autocomplete/form-region/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("ac-form-region", body("1"))}}, nil
			}, event.WithRegions("ac-form-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/autocomplete/form-region/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("ac-form-region", element.New("div", element.Props{ID: "ac-form-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("ac-form-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: "ac-form-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")), button.New(button.Props{ID: "ac-form-remove", OnClick: remove.Binding()}, antgo.Text("Remove")), antgo.Region("ac-form-region", body("0")))
		}
		scenes = append(scenes, Scenario{ID: "autocomplete-" + profile + "-demo", Title: profile, Description: "Native AutoComplete " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "autocomplete-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "16px", "width": "720px", "max-width": "100%"}}, children...))})
	}
	return scenes, nil
}

func autocompletePartsAudit() templ.Component {
	legacy := autocomplete.New(autocomplete.Props[string]{
		ID: "ac-legacy", Style: semantic.Style{"width": "280px"},
		DataSource: []any{"plain", autocomplete.DataSourceItem{Value: "alpha", Text: "Alpha label"}, autocomplete.Option{Value: "beta", Label: content.Text("Beta label"), Disabled: true}},
	})

	control := autocomplete.WrapInput(input.New(input.Props{ID: "ac-custom-field", Placeholder: "Custom field"}), func(native templ.Component) templ.Component {
		return element.New("div", element.Props{ID: "ac-custom-layout"}, native)
	})
	wrapped := autocomplete.New(autocomplete.Props[string]{ID: "ac-custom-view", Options: []autocomplete.Option{{Value: "project", Label: content.Text("Project")}}, Style: semantic.Style{"width": "280px"}}, control)
	return antgo.Group(legacy, wrapped)
}
