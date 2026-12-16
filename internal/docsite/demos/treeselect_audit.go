package demos

import (
	"context"
	"fmt"
	"net/http"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/treeselect"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"

	"github.com/a-h/templ"
)

func treeselectAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/treeselect/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func treeselectAuditNode(value, title string) treeselect.Node {
	return treeselect.Node{Value: value, Title: content.Text(title), Data: map[string]any{"business": value, "meta": map[string]any{"zero": 0, "nullable": nil, "flags": []any{false, ""}}}}
}

func treeselectAuditNodes() []treeselect.Node {
	a, b := treeselectAuditNode("a", "Alpha"), treeselectAuditNode("b", "Beta")
	disabled, locked := treeselectAuditNode("disabled", "Disabled"), treeselectAuditNode("locked", "Checkbox disabled")
	disabled.Disabled, locked.DisableCheckbox = true, true
	root, other := treeselectAuditNode("root", "Projects"), treeselectAuditNode("other", "Other")
	root.Children, other.Children = []treeselect.Node{a, b, disabled, locked}, []treeselect.Node{treeselectAuditNode("c", "Gamma")}
	return []treeselect.Node{root, other}
}

func treeselectAuditProps[T any](mux *http.ServeMux, app *antgo.App, profile, id string) (treeselect.Props[T], error) {
	p := treeselect.Props[T]{Ref: treeselect.NewRef(id), Key: key.String(id), Class: id + "-root", TreeData: treeselectAuditNodes(), TreeDefaultExpandedKeys: treeselect.Keys([]string{"root"}), Virtual: option.Some(false), AllowClear: true, Placeholder: "Choose a node", Style: semantic.Style{"width": "320px", "max-width": "100%"}}
	var err error
	if p.OnChange, err = treeselectAuditEndpoint[treeselect.Change[T]](mux, app, profile, id+"/change"); err != nil {
		return p, err
	}
	if p.OnSelect, err = treeselectAuditEndpoint[treeselect.Selection](mux, app, profile, id+"/select"); err != nil {
		return p, err
	}
	if p.OnDeselect, err = treeselectAuditEndpoint[treeselect.Selection](mux, app, profile, id+"/deselect"); err != nil {
		return p, err
	}
	if p.OnSearch, err = treeselectAuditEndpoint[treeselect.SearchChange](mux, app, profile, id+"/search"); err != nil {
		return p, err
	}
	if p.OnOpenChange, err = treeselectAuditEndpoint[treeselect.OpenChange](mux, app, profile, id+"/open"); err != nil {
		return p, err
	}
	if p.OnClear, err = treeselectAuditEndpoint[treeselect.Clear](mux, app, profile, id+"/clear"); err != nil {
		return p, err
	}
	if p.OnTreeExpand, err = treeselectAuditEndpoint[treeselect.KeysChange](mux, app, profile, id+"/expand"); err != nil {
		return p, err
	}
	if p.OnTreeLoad, err = treeselectAuditEndpoint[treeselect.KeysChange](mux, app, profile, id+"/loaded"); err != nil {
		return p, err
	}
	return p, nil
}

type treeselectAuditLabeled struct {
	Value string `json:"value"`
	Label string `json:"label"`
}

// TreeSelectAudit uses the real Select input, Tree events and explicit Go boundaries.
func TreeSelectAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"single", "checked-search", "virtual-load", "content-region", "collapsed"} {
		provider := config.Props{ID: "treeselect-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "treeselect-audit"}}}
		children := []templ.Component{button.New(button.Props{ID: "ts-outside"}, antgo.Text("Outside tree select"))}
		switch profile {
		case "collapsed":
			p, err := treeselectAuditProps[[]string](mux, app, profile, "ts-collapsed")
			if err != nil {
				return nil, err
			}
			p.Multiple, p.MaxTagCount = true, 1
			selected := state.New("ts-collapsed-selected", []string{"a", "b", "c"})
			p.Bind = state.Bind(selected)
			p.RenderMaxTagPlaceholder = func(ctx context.Context, items []treeselect.OmittedTag) (content.Node, error) {
				values := make([]string, len(items))
				for index, item := range items {
					if err := item.Value.Decode(&values[index]); err != nil {
						return content.Node{}, err
					}
				}
				return content.Text(fmt.Sprintf("Hidden %v", values)), nil
			}
			renderer, err := treeselect.NewRenderer("/queries/treeselect/collapsed/render", p, treeselect.RendererConfig{Version: "tag-rest@1"})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			children = append(children, renderer.TreeSelect(),
				button.New(button.Props{ID: "ts-collapsed-two", OnClick: event.Do[button.Click](state.Set(selected, []string{"a", "c"}))}, antgo.Text("Show two")),
				button.New(button.Props{ID: "ts-collapsed-one", OnClick: event.Do[button.Click](state.Set(selected, []string{"a"}))}, antgo.Text("Show one")),
			)
		case "single":
			provider.TreeSelect = &config.TreeSelectConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"root": "ts-provider-root", "popup.root": "ts-provider-popup", "popup.item": "ts-provider-item", "popup.itemTitle": "ts-provider-title", "popup.itemSwitcher": "ts-provider-switcher"}, Styles: semantic.Styles{"root": {"letter-spacing": "0.1px"}, "popup.itemTitle": {"color": "rgb(60, 80, 100)"}}}}
			for _, id := range []string{"ts-single", "ts-controlled"} {
				p, err := treeselectAuditProps[*string](mux, app, profile, id)
				if err != nil {
					return nil, err
				}
				if id == "ts-single" {
					p.DefaultValue = option.Some(treeselectText("a"))
					p.ClassNames = semantic.ClassNames{"root": "ts-local-root", "popup.root": "ts-local-popup", "popup.itemTitle": "ts-local-title"}
					p.Styles = semantic.Styles{"root": {"letter-spacing": "0.2px"}, "popup.itemTitle": {"font-weight": "500"}}
				} else {
					p.Value = option.Some(treeselectText("b"))
				}
				children = append(children, treeselect.New(p))
			}
			labeled, err := treeselectAuditProps[*treeselectAuditLabeled](mux, app, profile, "ts-labeled")
			if err != nil {
				return nil, err
			}
			labeled.LabelInValue, labeled.DefaultValue = true, option.Some(&treeselectAuditLabeled{Value: "a", Label: "Cached Alpha"})
			children = append(children, treeselect.New(labeled))
		case "checked-search":
			provider.Direction = config.RTL
			checked, err := treeselectAuditProps[[]string](mux, app, profile, "ts-check")
			if err != nil {
				return nil, err
			}
			checked.TreeCheckable, checked.ShowCheckedStrategy, checked.DefaultValue = true, treeselect.ShowParent, option.Some([]string{"a"})
			strict, err := treeselectAuditProps[[]treeselectAuditLabeled](mux, app, profile, "ts-strict")
			if err != nil {
				return nil, err
			}
			strict.TreeCheckable, strict.TreeCheckStrictly, strict.DefaultValue = true, true, option.Some([]treeselectAuditLabeled{{Value: "a", Label: "Alpha"}})
			search, err := treeselectAuditProps[*string](mux, app, profile, "ts-simple")
			if err != nil {
				return nil, err
			}
			search.TreeData = []treeselect.Node{}
			for _, row := range []struct {
				id, parent   int
				value, title string
			}{{1, 0, "root", "Projects"}, {2, 1, "a", "Alpha"}, {3, 1, "b", "Beta"}, {4, 0, "c", "Gamma"}} {
				n := treeselectAuditNode(row.value, row.title)
				n.Data.(map[string]any)["id"], n.Data.(map[string]any)["pId"] = row.id, row.parent
				search.TreeData = append(search.TreeData, n)
			}
			search.TreeDataSimpleMode = treeselect.SimpleModeConfig{RootPID: option.Some[any](0)}
			search.ShowSearch = treeselect.SearchConfig{TreeNodeFilterProp: option.Some("title")}
			children = append(children, treeselect.New(checked), treeselect.New(strict), treeselect.New(search))
		case "virtual-load":
			virtual, err := treeselectAuditProps[*string](mux, app, profile, "ts-virtual")
			if err != nil {
				return nil, err
			}
			virtual.TreeData, virtual.TreeDefaultExpandedKeys, virtual.Virtual, virtual.ListHeight = []treeselect.Node{}, treeselect.KeySet{}, option.Some(true), option.Some(168.0)
			for i := range 120 {
				virtual.TreeData = append(virtual.TreeData, treeselectAuditNode(fmt.Sprintf("row-%03d", i), fmt.Sprintf("Resource %03d", i)))
			}
			p, err := treeselectAuditProps[*string](mux, app, profile, "ts-lazy")
			if err != nil {
				return nil, err
			}
			p.TreeDefaultExpandedKeys = treeselect.KeySet{}
			var load event.Binding[treeselect.Load]
			lazy := func(loaded bool) templ.Component {
				q := p
				node := treeselectAuditNode("lazy", "Load branch")
				node.IsLeaf = option.Some(false)
				if loaded {
					node.Children = []treeselect.Node{treeselectAuditNode("loaded", "Loaded child")}
				}
				q.TreeData, q.LoadData = []treeselect.Node{node}, load
				return treeselect.New(q)
			}
			endpoint, err := event.NewEndpoint[treeselect.Load]("/events/treeselect/"+profile+"/ts-lazy/load", func(context.Context, treeselect.Load) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("ts-lazy-region", lazy(true))}}, nil
			}, event.WithRegions("ts-lazy-region"))
			if err != nil {
				return nil, err
			}
			load = endpoint.Binding()
			mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
			children = append(children, button.New(button.Props{ID: "ts-scroll", OnClick: event.Do[button.Click](virtual.Ref.ScrollTo(treeselect.ScrollConfig{Key: option.Some[any]("row-079"), Align: treeselect.ScrollTop}))}, antgo.Text("Resource 079")), treeselect.New(virtual), antgo.Region("ts-lazy-region", lazy(false)))
		case "content-region":
			bound := state.New("ts-bound-value", treeselectText("a"))
			p, err := treeselectAuditProps[*string](mux, app, profile, "ts-bound")
			if err != nil {
				return nil, err
			}
			p.Bind = state.Bind(bound)
			custom, err := treeselectAuditProps[*string](mux, app, profile, "ts-content")
			if err != nil {
				return nil, err
			}
			inputChanged, err := treeselectAuditEndpoint[input.Change](mux, app, profile, "input")
			if err != nil {
				return nil, err
			}
			root := treeselectAuditNode("root", "Workspace")
			root.Children = []treeselect.Node{treeselectAuditNode("a", "Alpha"), treeselectAuditNode("draft", "Draft"), treeselectAuditNode("b", "Beta")}
			custom.TreeData, custom.TreeTitleRender, custom.DefaultValue = []treeselect.Node{root}, treeselectGoTitle(inputChanged), option.Some(treeselectText("a"))
			renderer, err := treeselect.NewRenderer("/queries/treeselect/content-region/render", custom, treeselect.RendererConfig{Version: "treeselect-content-audit-v1"})
			if err != nil {
				return nil, err
			}
			mux.Handle(renderer.Path(), app.EventHandler(renderer))
			field, err := treeselectAuditProps[*string](mux, app, profile, "ts-form")
			if err != nil {
				return nil, err
			}
			values, err := treeselectAuditEndpoint[form.ValuesChange](mux, app, profile, "values")
			if err != nil {
				return nil, err
			}
			finish, err := treeselectAuditEndpoint[form.Submit[treeselectFormValues]](mux, app, profile, "finish")
			if err != nil {
				return nil, err
			}
			formRef := form.NewRef("ts-form-owner", option.Some(treeselectFormValues{Choices: []treeselectFormChoice{{Value: treeselectText("a")}}}))
			body := func(revision string) templ.Component {
				return antgo.Group(element.New("span", element.Props{ID: "ts-revision"}, antgo.Text(revision)), treeselect.New(p), renderer.TreeSelect(),
					form.New(form.Props[treeselectFormValues]{Ref: formRef, Layout: "vertical", OnValuesChange: values, OnFinish: finish}, form.Item(form.ItemProps{Name: form.Path("choices", 0, "value"), Label: "Project"}, treeselect.New(field)), button.New(button.Props{ID: "ts-submit", HTMLType: button.Submit}, antgo.Text("Submit")), button.New(button.Props{ID: "ts-reset", HTMLType: button.Reset}, antgo.Text("Reset"))))
			}
			refresh, err := event.NewEndpoint[button.Click]("/actions/treeselect/"+profile+"/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("ts-content-region", body("1"))}}, nil
			}, event.WithRegions("ts-content-region"))
			if err != nil {
				return nil, err
			}
			remove, err := event.NewEndpoint[button.Click]("/actions/treeselect/"+profile+"/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace("ts-content-region", element.New("span", element.Props{ID: "ts-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions("ts-content-region"))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			mux.Handle(remove.Path(), app.EventHandler(remove))
			children = append(children,
				button.New(button.Props{ID: "ts-set", OnClick: event.Do[button.Click](state.Set(bound, treeselectText("c")))}, antgo.Text("Set Gamma")),
				button.New(button.Props{ID: "ts-focus", OnClick: event.Do[button.Click](p.Ref.Focus())}, antgo.Text("Focus")),
				button.New(button.Props{ID: "ts-blur", OnClick: event.Do[button.Click](p.Ref.Blur())}, antgo.Text("Blur")),
				button.New(button.Props{ID: "ts-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh Region")),
				button.New(button.Props{ID: "ts-remove", OnClick: remove.Binding()}, antgo.Text("Remove Region")),
				element.New("div", element.Props{Style: semantic.Style{"width": "100%", "max-width": "100%"}}, antgo.Region("ts-content-region", body("0"))))
		}
		scenes = append(scenes, Scenario{ID: "treeselect-" + profile + "-demo", Title: profile, Description: "Native TreeSelect " + profile + " audit", Wide: true, Content: config.Provider(provider, element.New("div", element.Props{ID: "treeselect-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "24px", "width": "720px", "max-width": "100%", "min-width": "0"}}, children...))})
	}
	return scenes, nil
}
