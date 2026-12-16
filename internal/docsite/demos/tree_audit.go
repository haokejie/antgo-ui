package demos

import (
	"context"
	"fmt"
	"net/http"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/tree"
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

func treeAuditEndpoint[T any](mux *http.ServeMux, app *antgo.App, profile, name string) (event.Binding[T], error) {
	endpoint, err := event.NewEndpoint[T]("/events/tree/"+profile+"/"+name, func(context.Context, T) (event.Result, error) { return event.Result{}, nil })
	if err != nil {
		return event.Binding[T]{}, err
	}
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return endpoint.Binding(), nil
}

func treeAuditProps(mux *http.ServeMux, app *antgo.App, profile, id string) (tree.Props[string], error) {
	p := tree.Props[string]{ID: id, Key: key.String(id), Attrs: templ.Attributes{"data-audit-tree": id}, Virtual: option.Some(false), Style: semantic.Style{"width": "320px"}}
	var err error
	if p.OnExpand, err = treeAuditEndpoint[tree.ExpandChange[string]](mux, app, profile, id+"/expand"); err != nil {
		return p, err
	}
	if p.OnSelect, err = treeAuditEndpoint[tree.SelectChange[string]](mux, app, profile, id+"/select"); err != nil {
		return p, err
	}
	if p.OnCheck, err = treeAuditEndpoint[tree.CheckChange[string]](mux, app, profile, id+"/check"); err != nil {
		return p, err
	}
	if p.OnClick, err = treeAuditEndpoint[tree.MouseInfo[string]](mux, app, profile, id+"/click"); err != nil {
		return p, err
	}
	if p.OnKeyDown, err = treeAuditEndpoint[event.DOMEvent](mux, app, profile, id+"/key"); err != nil {
		return p, err
	}
	return p, nil
}

func treeAuditNode(nodeKey, title string) tree.Node {
	return tree.Node{Key: nodeKey, Title: content.Text(title), Attrs: templ.Attributes{"data-audit-key": nodeKey}, Data: map[string]any{"business": nodeKey, "zero": 0, "nullable": nil}}
}

func treeAuditNodes() []tree.Node {
	a, b := treeAuditNode("a", "Alpha"), treeAuditNode("b", "Beta")
	disabled := treeAuditNode("disabled", "Disabled")
	disabled.Disabled = true
	locked := treeAuditNode("checkbox-disabled", "Checkbox disabled")
	locked.DisableCheckbox = true
	root := treeAuditNode("root", "Projects")
	root.Children = []tree.Node{a, b, disabled, locked}
	return []tree.Node{root, treeAuditNode("other", "Other")}
}

func treeAuditModel(p tree.Props[string], updated bool) templ.Component {
	p.Ref, p.ID = tree.NewRef("tree-model"), ""
	p.ShowLine = tree.LineConfig{ShowLeafIcon: true}
	p.Style = semantic.Style{"width": "320px"}
	root := treeAuditNode("root", "Workspace")
	note := treeAuditNode("note", "")
	initial := "title draft"
	b, c := treeAuditNode("b", "Beta"), treeAuditNode("c", "Gamma")
	if updated {
		initial, b.Title, p.Style["width"] = "new server default", content.Text("Beta revised"), "360px"
		b, c = c, b
	}
	note.Title = content.View(input.New(input.Props{ID: "tree-title-input", Key: key.String("title-input"), DefaultValue: option.Some(initial), Attrs: templ.Attributes{"aria-label": "tree title draft"}, Style: semantic.Style{"width": "112px"}}))
	root.Children = []tree.Node{treeAuditNode("a", "Alpha"), note, b, c}
	p.TreeData = []tree.Node{root}
	return tree.New(p)
}

// TreeAudit concentrates real interaction and explicit server Region boundaries.
func TreeAudit(mux *http.ServeMux, app *antgo.App) ([]Scenario, error) {
	scenes := []Scenario{}
	for _, profile := range []string{"interaction", "check", "model", "virtual"} {
		provider := config.Props{ID: "tree-" + profile + "-scope", Theme: &theme.Config{Hashed: option.Some(false), CSSVar: &theme.CSSVar{Prefix: option.Some("ant"), Key: "tree-audit"}}}
		var body templ.Component
		switch profile {
		case "interaction":
			provider.Direction = config.RTL
			p, err := treeAuditProps(mux, app, profile, "tree-interaction")
			if err != nil {
				return nil, err
			}
			p.TreeData, p.ShowLine = treeAuditNodes(), tree.LineConfig{ShowLeafIcon: true}
			q, err := treeAuditProps(mux, app, profile, "tree-controlled")
			if err != nil {
				return nil, err
			}
			q.TreeData, q.DefaultExpandedKeys, q.SelectedKeys = treeAuditNodes(), option.Some([]string{"root"}), option.Some([]string{"a"})
			body = antgo.Group(tree.New(p), tree.New(q))
		case "check":
			p, err := treeAuditProps(mux, app, profile, "tree-conduct")
			if err != nil {
				return nil, err
			}
			p.TreeData, p.Checkable, p.DefaultExpandAll, p.DefaultCheckedKeys = treeAuditNodes(), true, true, option.Some([]string{"a"})
			q, err := treeAuditProps(mux, app, profile, "tree-strict")
			if err != nil {
				return nil, err
			}
			q.TreeData, q.Checkable, q.CheckStrictly, q.DefaultExpandAll, q.DefaultCheckedKeys = treeAuditNodes(), true, true, true, option.Some([]string{"a"})
			body = antgo.Group(tree.New(p), tree.New(q))
		case "virtual":
			const id, region = "tree-virtual", "tree-virtual-region"
			p, err := treeAuditProps(mux, app, profile, id)
			if err != nil {
				return nil, err
			}
			if p.OnScroll, err = treeAuditEndpoint[event.DOMEvent](mux, app, profile, id+"/scroll"); err != nil {
				return nil, err
			}
			if p.OnDragStart, err = treeAuditEndpoint[tree.DragInfo[string]](mux, app, profile, id+"/drag-start"); err != nil {
				return nil, err
			}
			if p.OnDrop, err = treeAuditEndpoint[tree.DropInfo[string]](mux, app, profile, id+"/drop"); err != nil {
				return nil, err
			}
			if p.OnDragEnd, err = treeAuditEndpoint[tree.DragInfo[string]](mux, app, profile, id+"/drag-end"); err != nil {
				return nil, err
			}
			if p.OnLoad, err = treeAuditEndpoint[tree.LoadChange[string]](mux, app, profile, id+"/loaded"); err != nil {
				return nil, err
			}
			p.Height, p.Virtual, p.Draggable = option.Some(196.0), option.Some(true), true
			leaf := func(id, title string) tree.Node {
				node := treeAuditNode(id, title)
				node.IsLeaf = option.Some(true)
				return node
			}
			render := func(loaded bool) templ.Component {
				current := p
				branch, lazy := treeAuditNode("group", "Group"), treeAuditNode("lazy", "Load branch")
				branch.Children = []tree.Node{leaf("nested", "Nested row")}
				lazy.IsLeaf = option.Some(false)
				if loaded {
					lazy.Children = []tree.Node{leaf("loaded", "Loaded row")}
				}
				current.TreeData = []tree.Node{branch, lazy}
				for i := range 60 {
					current.TreeData = append(current.TreeData, leaf(fmt.Sprintf("row-%02d", i), fmt.Sprintf("Row %02d", i)))
				}
				return tree.New(current)
			}
			load, err := event.NewEndpoint[tree.NodeInfo[string]]("/events/tree/virtual/tree-virtual/load", func(context.Context, tree.NodeInfo[string]) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(region, render(true))}}, nil
			}, event.WithRegions(region))
			if err != nil {
				return nil, err
			}
			p.LoadData = load.Binding()
			mux.Handle(load.Path(), app.EventHandler(load))
			body = antgo.Region(region, render(false))
		case "model":
			provider.Direction = config.RTL
			provider.Tree = &semantic.Config{Class: "tree-provider", ClassNames: semantic.ClassNames{"root": "provider-root", "item": "provider-item", "itemIcon": "provider-icon", "itemTitle": "provider-title", "itemSwitcher": "provider-switcher"}, Styles: semantic.Styles{"itemTitle": {"color": "rgb(90, 60, 130)"}, "item": {"min-height": "28px"}}}
			selected, expanded := state.New("tree-selected", []string{"a"}), state.New("tree-expanded", []string{"root"})
			p, err := treeAuditProps(mux, app, profile, "tree-model")
			if err != nil {
				return nil, err
			}
			p.BindSelected, p.BindExpanded = state.Bind(selected), state.Bind(expanded)
			region := "tree-audit-region"
			refresh, err := event.NewEndpoint[button.Click]("/actions/tree/refresh", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(region, treeAuditModel(p, true))}}, nil
			}, event.WithRegions(region))
			if err != nil {
				return nil, err
			}
			mux.Handle(refresh.Path(), app.EventHandler(refresh))
			remove, err := event.NewEndpoint[button.Click]("/actions/tree/remove", func(context.Context, button.Click) (event.Result, error) {
				return event.Result{Fragments: []event.Fragment{event.Replace(region, element.New("div", element.Props{ID: "tree-removed"}, antgo.Text("Removed")))}}, nil
			}, event.WithRegions(region))
			if err != nil {
				return nil, err
			}
			mux.Handle(remove.Path(), app.EventHandler(remove))
			ref := tree.NewRef("tree-model")
			body = antgo.Group(antgo.Region(region, treeAuditModel(p, false)),
				button.New(button.Props{ID: "tree-set", OnClick: event.Do[button.Click](state.Set(selected, []string{"c"}))}, antgo.Text("Select Gamma")),
				button.New(button.Props{ID: "tree-focus", OnClick: event.Do[button.Click](ref.Focus())}, antgo.Text("Focus tree")),
				button.New(button.Props{ID: "tree-blur", OnClick: event.Do[button.Click](ref.Blur())}, antgo.Text("Blur tree")),
				button.New(button.Props{ID: "tree-refresh", OnClick: refresh.Binding()}, antgo.Text("Refresh")),
				button.New(button.Props{ID: "tree-remove", OnClick: remove.Binding()}, antgo.Text("Remove")))
		}
		scenes = append(scenes, Scenario{ID: "tree-" + profile + "-demo", Title: profile, Description: "Native Tree " + profile + " audit", Content: config.Provider(provider, element.New("div", element.Props{ID: "tree-audit-host", Style: semantic.Style{"display": "flex", "flex-direction": "column", "align-items": "flex-start", "gap": "32px", "width": "520px", "max-width": "100%"}}, body)), Wide: true})
	}
	return scenes, nil
}
