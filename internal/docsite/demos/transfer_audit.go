package demos

import (
	"context"
	"fmt"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/transfer"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"io"
	"net/http"
	"slices"
	"strings"

	"github.com/a-h/templ"
)

func transferAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/transfer/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func transferAuditRecords() []transfer.Item {
	return []transfer.Item{{Key: "a", Title: "Alpha"}, {Key: "b", Title: "Beta"}, {Key: "c", Title: "Charlie", Disabled: true}, {Key: "d", Title: "Delta"}, {Key: "e", Title: "Echo"}, {Key: "f", Title: "Foxtrot"}}
}
func transferAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string) (transfer.Props[string], error) {
	change, err := transferAuditEndpoint[transfer.Change[string]](mux, app, profile, id+"/change")
	if err != nil {
		return transfer.Props[string]{}, err
	}
	selected, err := transferAuditEndpoint[transfer.SelectChange[string]](mux, app, profile, id+"/select")
	if err != nil {
		return transfer.Props[string]{}, err
	}
	search, err := transferAuditEndpoint[transfer.SearchChange](mux, app, profile, id+"/search")
	if err != nil {
		return transfer.Props[string]{}, err
	}
	return transfer.Props[string]{ID: id, Key: key.String(id), Ref: transfer.NewRef(id), Attrs: templ.Attributes{"data-audit-transfer": id}, DataSource: transferAuditRecords(), Titles: []content.Node{content.Text("Source"), content.Text("Target")}, Render: func(item transfer.Item) transfer.RenderResult {
		return transfer.RenderResult{Label: content.Text(item.Title)}
	}, OnChange: change, OnSelectChange: selected, OnSearch: search}, nil
}
func transferAuditDraft(id, value string) templ.Component {
	return input.New(input.Props{ID: id, Key: key.String(id), DefaultValue: option.Some(value), Style: semantic.Style{"width": "100px"}, Attrs: templ.Attributes{"aria-label": id}})
}
func transferAuditRow(item transfer.Item) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		role, ok := transfer.ContentRole(ctx)
		if !ok {
			return fmt.Errorf("transfer audit: missing row content role")
		}
		return transferAuditDraft("transfer-content-"+string(role.Side)+"-row-"+item.Key.(string), "Draft "+item.Title).Render(ctx, w)
	})
}

type transferAuditFormValues struct {
	Targets []string `json:"targets"`
}

// TransferAudit exercises the real child controls and the single Transfer selection owner.
func TransferAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"basic", "search-pagination", "content", "form", "parts"} {
		provider := config.Props{ID: "transfer-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "transfer-audit"}}}
		children := []templ.Component{}
		switch profile {
		case "parts":
			children = append(children, transferPartsAudit())
		case "basic":
			bound, err := transferAuditProps(mux, app, profile, "transfer-basic-bound")
			if err != nil {
				return nil, err
			}
			bound.BindTargetKeys = state.Bind(state.New("transfer-basic-targets", []string{"e"}))
			bound.BindSelectedKeys = state.Bind(state.New("transfer-basic-selected", []string{}))
			controlled, err := transferAuditProps(mux, app, profile, "transfer-basic-controlled")
			if err != nil {
				return nil, err
			}
			controlled.TargetKeys, controlled.SelectedKeys = option.Some([]string{"e"}), option.Some([]string{"a"})
			children = append(children, transfer.New(bound), transfer.New(controlled))
		case "search-pagination":
			p, err := transferAuditProps(mux, app, profile, "transfer-search")
			if err != nil {
				return nil, err
			}
			p.BindTargetKeys = state.Bind(state.New("transfer-search-targets", []string{"e", "f"}))
			p.ShowSearch, p.OneWay, p.Pagination = true, true, transfer.PaginationConfig{PageSize: option.Some(2.0)}
			p.Locale = &transfer.Locale{SearchPlaceholder: option.Some("Search records"), SelectCurrent: option.Some("Select current"), SelectAll: option.Some("Select all"), DeselectAll: option.Some("Deselect all"), SelectInvert: option.Some("Invert current"), RemoveCurrent: option.Some("Remove current"), RemoveAll: option.Some("Remove all"), Remove: option.Some("Remove")}
			children = append(children, transfer.New(p))
		case "content":
			p, err := transferAuditProps(mux, app, profile, "transfer-content")
			if err != nil {
				return nil, err
			}
			p.ShowSearch = true
			p.DataSource = p.DataSource[:3]
			p.DataSource[2].Disabled = false
			p.BindTargetKeys = state.Bind(state.New("transfer-content-targets", []string{"c"}))
			p.Render = func(item transfer.Item) transfer.RenderResult {
				return transfer.RenderResult{Label: content.View(transferAuditRow(item)), Value: option.Some(item.Title)}
			}
			p.Footer = []content.Node{content.View(transferAuditDraft("transfer-content-footer-source", "Source draft")), content.View(transferAuditDraft("transfer-content-footer-target", "Target draft"))}
			action, err := transferAuditEndpoint[button.Click](mux, app, profile, "transfer-content/action")
			if err != nil {
				return nil, err
			}
			p.RenderAction = func(info transfer.ActionInfo) content.Node {
				return info.Render(button.Props{ID: "transfer-content-move-" + string(info.Direction), Type: button.Primary, Size: button.Small, OnClick: action}, antgo.Text("Move "+string(info.Direction)))
			}
			provider.Direction = config.RTL
			names := semantic.ClassNames{}
			for _, part := range []string{"root", "section", "header", "title", "body", "list", "item", "itemIcon", "itemContent", "footer", "actions", "source.section", "source.header", "source.title", "source.body", "source.list", "source.item", "source.itemIcon", "source.itemContent", "source.footer", "target.section", "target.header", "target.title", "target.body", "target.list", "target.item", "target.itemIcon", "target.itemContent", "target.footer"} {
				names[part] = "provider-" + strings.ReplaceAll(part, ".", "-")
			}
			provider.Transfer = &config.TransferConfig{Config: semantic.Config{Class: "provider-transfer", Style: semantic.Style{"letter-spacing": "0.2px"}, ClassNames: names, Styles: semantic.Styles{"header": {"background-color": "rgb(245, 248, 252)"}, "source.itemContent": {"outline-color": "rgb(30, 60, 90)"}, "target.footer": {"padding": "7px"}}}}
			p.Class, p.RootClass, p.ClassNames = "caller-transfer", "caller-root", semantic.ClassNames{"root": "local-root", "source.title": "local-source-title", "target.itemContent": "local-target-content"}
			p.Styles = semantic.Styles{"section": {"border-radius": "6px"}, "target.header": {"background-color": "rgb(247, 242, 251)"}}
			body := func(updated bool) templ.Component {
				text := "0"
				if updated {
					text = "1"
				}
				return antgo.Group(element.New("span", element.Props{ID: "transfer-content-revision"}, antgo.Text(text)), transfer.New(p))
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/transfer/content/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("transfer-content-region", body(true))}}, nil
			}, event.WithRegions("transfer-content-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/transfer/content/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("transfer-content-region", element.New("div", element.Props{ID: "transfer-content-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("transfer-content-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children, button.New(button.Props{ID: "transfer-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Region")), button.New(button.Props{ID: "transfer-remove", OnClick: remove.Binding()}, antgo.Text("Remove Region")), antgo.Region("transfer-content-region", body(false)))
		case "form":
			p, err := transferAuditProps(mux, app, profile, "transfer-form-control")
			if err != nil {
				return nil, err
			}
			finish, err := event.NewEndpoint[form.Submit[transferAuditFormValues]]("/events/transfer/form/finish", func(_ context.Context, data form.Submit[transferAuditFormValues]) (event.Result, error) {
				if !slices.Equal(data.Values.Targets, []string{"a", "e"}) {
					return event.Result{}, fmt.Errorf("transfer audit: decoded targets = %v, want [a e]", data.Values.Targets)
				}
				return event.Result{}, nil
			})
			if err != nil {
				return nil, err
			}
			mux.Handle(finish.Path(), app.EventHandler(finish))
			changed, err := transferAuditEndpoint[form.ValuesChange](mux, app, profile, "values")
			if err != nil {
				return nil, err
			}
			ref := form.NewRef[transferAuditFormValues]("transfer-audit-form", option.Some(transferAuditFormValues{Targets: []string{"e"}}))
			children = append(children, form.New(form.Props[transferAuditFormValues]{Ref: ref, Layout: "vertical", OnFinish: finish.Binding(), OnValuesChange: changed}, form.Item(form.ItemProps{Name: form.Path("targets"), Label: "Assigned records", HasFeedback: option.Some(true), ValidateStatus: option.Some(form.StatusWarning)}, transfer.New(p)), button.New(button.Props{ID: "transfer-form-submit", Type: button.Primary, HTMLType: button.Submit}, antgo.Text("Submit form")), button.New(button.Props{ID: "transfer-form-reset", HTMLType: button.Reset}, antgo.Text("Reset form"))))
		}
		scenes = append(scenes, Scenario{ID: "transfer-" + profile + "-demo", Title: profile, Description: "Native Transfer " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "transfer-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "24px", "width": "720px", "max-width": "100%"}}, children...))})
	}
	return scenes, nil
}

func transferPartsAudit() templ.Component {
	target := state.New("tf-list-target-keys", []string{"b"})
	selected := state.New("tf-list-checked-keys", []string{})
	options := []transfer.Item{
		{Key: "a", Title: "Alpha", Label: content.Text("Alpha")},
		{Key: "b", Title: "Beta", Label: content.Text("Beta")},
		{Key: "c", Title: "Gamma", Label: content.Text("Gamma")},
	}
	left, right := transfer.NewRef("tf-standalone-source"), transfer.NewRef("tf-standalone-target")
	section := func(side transfer.Side, ref transfer.Ref) templ.Component {
		return transfer.List(side, transfer.Props[string]{Ref: ref, DataSource: options, ShowSearch: true,
			BindTargetKeys: state.Bind(target), BindSelectedKeys: state.Bind(selected), ShowSelectAll: option.Some(true),
		})
	}
	return element.New("div", element.Props{Style: semantic.Style{"display": "flex", "gap": "12px", "align-items": "center", "flex-wrap": "wrap"}},
		section(transfer.Source, left),
		transfer.Operation(transfer.OperationProps{
			ID: "tf-standalone-controls", LeftActive: true, RightActive: true, Actions: []content.Node{content.Text("Move right"), content.Text("Move left")},
			MoveToRight: event.Do[button.Click](left.Move(transfer.Right)), MoveToLeft: event.Do[button.Click](right.Move(transfer.Left)),
		}),
		section(transfer.Target, right),
		transfer.Search(input.Props{ID: "tf-standalone-search", Placeholder: "Standalone filter"}),
	)
}
