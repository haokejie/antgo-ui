package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/mentions"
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

	"github.com/a-h/templ"
)

func mentionsAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/mentions/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func mentionsAuditOptions() []mentions.Option {
	return []mentions.Option{{Value: option.Some("alice"), Label: content.Text("Alice label")}, {Value: option.Some("alfred"), Label: content.Text("Disabled label"), Disabled: true}, {Value: option.Some("allen"), Label: content.Text("Allen label")}, {Value: option.Some("bob"), Label: content.Text("Bob label")}}
}

func mentionsAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string) (mentions.Props, error) {
	changed, err := mentionsAuditEndpoint[mentions.Change](mux, app, profile, id+"/change")
	if err != nil {
		return mentions.Props{}, err
	}
	searched, err := mentionsAuditEndpoint[mentions.Search](mux, app, profile, id+"/search")
	if err != nil {
		return mentions.Props{}, err
	}
	selected, err := mentionsAuditEndpoint[mentions.Select](mux, app, profile, id+"/select")
	if err != nil {
		return mentions.Props{}, err
	}
	cleared, err := mentionsAuditEndpoint[mentions.Clear](mux, app, profile, id+"/clear")
	if err != nil {
		return mentions.Props{}, err
	}
	return mentions.Props{Ref: mentions.NewRef(id), Key: key.String(id), Options: mentionsAuditOptions(), Placeholder: "Type @ to mention", Rows: option.Some(2), PopupClass: "popup-" + id, Style: semantic.Style{"width": "360px", "max-width": "100%"}, OnChange: changed, OnSearch: searched, OnSelect: selected, OnClear: cleared}, nil
}

func mentionsAuditWrap(id string, child templ.Component) templ.Component {
	return element.New("div", element.Props{Attrs: templ.Attributes{"data-audit-mn": id}, Style: semantic.Style{"width": "360px", "max-width": "100%"}}, child)
}

type mentionsAuditEntry struct {
	Message string `json:"message"`
}
type mentionsAuditFormValues struct {
	Entries []mentionsAuditEntry `json:"entries"`
}

func MentionsAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"basic", "caret", "states", "form-region", "count"} {
		provider := config.Props{ID: "mentions-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "mentions-audit"}}}
		children := []templ.Component{}
		switch profile {
		case "count":
			p, err := mentionsAuditProps(mux, app, profile, "mn-count")
			if err != nil {
				return nil, err
			}
			p.Bind, p.AllowClear = state.Bind(state.New("mn-count-value", "abcde")), true
			p.Count = &input.CountConfig{Max: option.Some(3.0), Strategy: graphemeCount(), ExceedFormatter: graphemeClip(), Show: true}
			warning := mentions.Props{ID: "mn-warn", DefaultValue: option.Some("abcde"), Count: &input.CountConfig{Max: option.Some(3.0), Show: countDisplay()}}
			children = append(children, mentionsAuditWrap("mn-count", mentions.New(p)), mentionsAuditWrap("mn-warn", mentions.New(warning)))
		case "basic":
			p, err := mentionsAuditProps(mux, app, profile, "mn-basic")
			if err != nil {
				return nil, err
			}
			p.Bind, p.AllowClear = state.Bind(state.New("mn-basic-value", "Hello ")), true
			children = append(children, mentionsAuditWrap("mn-basic", mentions.New(p)))
		case "caret":
			provider.Direction = config.RTL
			p, err := mentionsAuditProps(mux, app, profile, "mn-caret")
			if err != nil {
				return nil, err
			}
			p.DefaultValue, p.Placement, p.Rows = option.Some("头😀\n@al 后文"), "top", option.Some(3)
			multi, err := mentionsAuditProps(mux, app, profile, "mn-multi")
			if err != nil {
				return nil, err
			}
			multi.Prefix, multi.Split = []string{"@@", "#"}, option.Some("::")
			children = append(children, mentionsAuditWrap("mn-caret", mentions.New(p)), mentionsAuditWrap("mn-multi", mentions.New(multi)))
		case "states":
			provider.Mentions = &config.MentionsConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"root": "mn-provider-root", "textarea": "mn-provider-textarea", "popup": "mn-provider-popup", "suffix": "mn-provider-suffix"}, Styles: semantic.Styles{"root": {"letter-spacing": "0.2px"}, "popup": {"min-width": "180px"}}}, AllowClear: true, Variant: config.Filled}
			for _, id := range []string{"mn-loading", "mn-clear", "mn-clear-disabled", "mn-readonly", "mn-rich"} {
				p, err := mentionsAuditProps(mux, app, profile, id)
				if err != nil {
					return nil, err
				}
				switch id {
				case "mn-loading":
					p.Loading = true
				case "mn-clear":
					p.DefaultValue, p.AutoSize = option.Some("@alice "), mentions.AutoSizeOptions{MinRows: option.Some(2.0), MaxRows: option.Some(3.0)}
				case "mn-clear-disabled":
					p.DefaultValue, p.AllowClear = option.Some("@alice "), mentions.ClearOptions{Disabled: option.Some(true)}
				case "mn-readonly":
					p.DefaultValue, p.ReadOnly = option.Some("@alice readonly"), true
				case "mn-rich":
					p.Options = []mentions.Option{{Value: option.Some("alice"), Label: content.View(element.New("strong", element.Props{Attrs: templ.Attributes{"data-rich-mention": "alice"}}, antgo.Text("Alice Go label")))}}
					p.OnSelect = event.Binding[mentions.Select]{}
				}
				children = append(children, mentionsAuditWrap(id, mentions.New(p)))
			}
		case "form-region":
			p, err := mentionsAuditProps(mux, app, profile, "mn-form")
			if err != nil {
				return nil, err
			}
			changed, err := mentionsAuditEndpoint[form.ValuesChange](mux, app, profile, "values")
			if err != nil {
				return nil, err
			}
			finish, err := event.NewEndpoint[form.Submit[mentionsAuditFormValues]]("/events/mentions/form-region/finish", func(_ context.Context, data form.Submit[mentionsAuditFormValues]) (event.Result, error) {
				if len(data.Values.Entries) != 1 || data.Values.Entries[0].Message != "@alice" {
					return event.Result{}, fmt.Errorf("mentions audit: typed message differs: %+v", data.Values)
				}
				parsed, err := mentions.GetMentions(data.Values.Entries[0].Message)
				if err != nil {
					return event.Result{}, err
				}
				if len(parsed) != 1 || parsed[0].Prefix != "@" || parsed[0].Value != "alice" {
					return event.Result{}, fmt.Errorf("mentions audit: parsed mention differs: %+v", parsed)
				}
				return event.Result{}, nil
			})
			if err != nil {
				return nil, err
			}
			mux.Handle(finish.Path(), app.EventHandler(finish))
			ref := form.NewRef("mn-form-owner", option.Some(mentionsAuditFormValues{Entries: []mentionsAuditEntry{{Message: ""}}}))
			body := func(revision string) templ.Component {
				return antgo.Group(element.New("span", element.Props{ID: "mn-form-revision"}, antgo.Text(revision)), form.New(form.Props[mentionsAuditFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding(), OnValuesChange: changed}, mentionsAuditWrap("mn-form", form.Item(form.ItemProps{Name: form.Path("entries", 0, "message"), Label: "Message", NormalizeExpr: expr.Trim(expr.Value()), HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusWarning)}, mentions.New(p))), button.New(button.Props{ID: "mn-form-submit", HTMLType: button.Submit}, antgo.Text("Submit")), button.New(button.Props{ID: "mn-form-reset", HTMLType: button.Reset}, antgo.Text("Reset"))))
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/mentions/form-region/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("mn-form-region", body("1"))}}, nil
			}, event.WithRegions("mn-form-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/mentions/form-region/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("mn-form-region", element.New("div", element.Props{ID: "mn-form-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("mn-form-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: "mn-form-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")), button.New(button.Props{ID: "mn-form-remove", OnClick: remove.Binding()}, antgo.Text("Remove")), antgo.Region("mn-form-region", body("0")))
		}
		scenes = append(scenes, Scenario{ID: "mentions-" + profile + "-demo", Title: profile, Description: "Native Mentions " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "mentions-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "16px", "width": "720px", "max-width": "100%"}}, children...))})
	}
	return scenes, nil
}
