package treedemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/flex"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/components/segmented"
	"github.com/haokejie/antgo-ui/components/switcher"
	"github.com/haokejie/antgo-ui/components/tree"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strconv"
	"strings"
	"time"
)

func family() []tree.Node {
	return []tree.Node{{
		Key:   "0-0",
		Title: content.Text("parent 1"),
		Children: []tree.Node{
			{
				Key:      "0-0-0",
				Title:    content.Text("parent 1-0"),
				Children: []tree.Node{{Key: "0-0-0-0", Title: content.Text("leaf")}, {Key: "0-0-0-1", Title: content.Text("leaf")}},
			},
			{
				Key:      "0-0-1",
				Title:    content.Text("parent 1-1"),
				Children: []tree.Node{{Key: "0-0-1-0", Title: content.Text("leaf")}},
			},
		},
	}}
}

// Demo: basic
func Basic() templ.Component {
	nodes := family()
	first, second := &nodes[0].Children[0], &nodes[0].Children[1]
	first.Disabled = true
	first.Children[0].DisableCheckbox = true
	second.Children[0].Title = content.View(element.New("span", element.Props{Style: semantic.Style{"color": "#1677ff"}}, antgo.Text("sss")))
	expanded := option.Some([]string{"0-0-0", "0-0-1"})
	return tree.New(tree.Props[string]{
		TreeData:            nodes,
		Checkable:           true,
		DefaultExpandedKeys: expanded,
		DefaultSelectedKeys: option.Some([]string{"0-0-1"}),
		DefaultCheckedKeys:  expanded,
	})
}

func branches(parent string, depth, width, branchCount int) []tree.Node {
	var nodes []tree.Node
	for i := range width {
		id := parent + "-" + strconv.Itoa(i)
		n := tree.Node{Key: id, Title: content.Text(id)}
		if depth > 0 && i < branchCount {
			n.Children = branches(id, depth-1, width, branchCount)
		}
		nodes = append(nodes, n)
	}
	return nodes
}

// Demo: basic-controlled
func BasicControlled() templ.Component {
	expanded := state.New("tree-expanded", []string{"0-0", "0-0-0", "0-0-1"})
	checked := state.New("tree-checked", []string{"0-0-0"})
	selected := state.New("tree-selected", []string{})
	return tree.New(tree.Props[string]{
		TreeData:     branches("0", 2, 3, 2),
		Checkable:    true,
		BindExpanded: state.Bind(expanded),
		BindChecked:  state.Bind(checked),
		BindSelected: state.Bind(selected),
	})
}

// Demo: dynamic
func Dynamic(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "tree-dynamic-preview"
	var load event.Binding[tree.NodeInfo[string]]
	type progress struct {
		Loaded [2]bool `json:"loadedRoots"`
	}
	render := func(p progress) templ.Component {
		var nodes []tree.Node
		for i, loaded := range p.Loaded {
			key := strconv.Itoa(i)
			root := tree.Node{Key: key, Title: content.Text("Expand to load"), IsLeaf: option.Some(false), Data: p}
			if loaded {
				root.Children = []tree.Node{
					{Key: key + "-0", Title: content.Text("Child Node"), IsLeaf: option.Some(true)},
					{Key: key + "-1", Title: content.Text("Child Node"), IsLeaf: option.Some(true)},
				}
			}
			nodes = append(nodes, root)
		}
		nodes = append(nodes, tree.Node{Key: "2", Title: content.Text("Tree Node"), IsLeaf: option.Some(true)})
		return tree.New(tree.Props[string]{ID: "tree-lazy", TreeData: nodes, LoadData: load})
	}
	endpoint, err := event.NewEndpoint[tree.NodeInfo[string]](
		"/actions/tree/load",
		func(ctx context.Context, e tree.NodeInfo[string]) (event.Result, error) {
			var p progress
			if err := e.Data.Decode(&p); err != nil {
				return event.Result{}, err
			}
			i, err := strconv.Atoi(e.Key)
			if err != nil || i < 0 || i >= len(p.Loaded) {
				return event.Result{}, errors.New("invalid branch")
			}
			select {
			case <-ctx.Done():
				return event.Result{}, ctx.Err()
			case <-time.After(time.Second):
			}
			p.Loaded[i] = true
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(p))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	load = endpoint.Binding()
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return antgo.Region(id, render(progress{})), nil
}

// Demo: search
func Search(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "tree-search-preview"
	expandedKeys := state.New("tree-search-expanded", []string{})
	search := func(e input.Change) (templ.Component, []string) {
		nodes := branches("0", 2, 3, 2)
		expanded := []string{}
		var mark func([]tree.Node) bool
		mark = func(items []tree.Node) bool {
			found := false
			for i, n := range items {
				key := n.Key.(string)
				if mark(n.Children) {
					expanded = append(expanded, key)
					found = true
				}
				if before, after, ok := strings.Cut(key, e.Value); ok && e.Value != "" {
					items[i].Title = content.View(antgo.Group(
						antgo.Text(before),
						element.New("span", element.Props{Style: semantic.Style{"color": "#f50"}}, antgo.Text(e.Value)),
						antgo.Text(after),
					))
					found = true
				}
			}
			return found
		}
		mark(nodes)
		return tree.New(tree.Props[string]{TreeData: nodes, BindExpanded: state.Bind(expandedKeys)}), expanded
	}
	change, err := event.NewEndpoint[input.Change]("/actions/showcase/"+id, func(_ context.Context, e input.Change) (event.Result, error) {
		view, keys := search(e)
		return event.Result{
			Fragments: []event.Fragment{event.Replace(id, view)},
			Commands:  []event.Command{event.Send(state.Set(expandedKeys, keys))},
		}, nil
	}, event.WithRegions(id))
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	initial, _ := search(input.Change{})
	return stack(
		input.New(input.Props{Placeholder: "Search", OnChange: change.Binding(), AllowClear: true}),
		antgo.Region(id, initial),
	), nil
}

// Demo: line
func Line(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	type display struct {
		Line bool   `json:"line"`
		Icon bool   `json:"icon"`
		Leaf string `json:"leaf"`
	}
	initial := display{Line: true, Leaf: "True"}
	const id = "tree-line-preview"
	render := func(d display) templ.Component {
		p := tree.Props[string]{
			TreeData:            family(),
			ShowIcon:            option.Some(d.Icon),
			Icon:                content.Text("▣"),
			DefaultExpandedKeys: option.Some([]string{"0-0-0"}),
		}
		if d.Line {
			line := tree.LineConfig{ShowLeafIcon: d.Leaf == "True"}
			if d.Leaf == "Custom icon" {
				line.ShowLeafIcon = content.Text("✓")
			}
			p.ShowLine = line
		}
		return tree.New(p)
	}
	change, err := event.NewEndpoint[form.ValuesChange](
		"/actions/tree/line",
		func(_ context.Context, e form.ValuesChange) (event.Result, error) {
			var d display
			if err := e.AllValues.Decode(&d); err != nil {
				return event.Result{}, err
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(d))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	mux.Handle(change.Path(), app.EventHandler(change))
	return antgo.Group(
		form.New(
			form.Props[display]{ID: "tree-line-options", InitialValues: option.Some(initial), OnValuesChange: change.Binding()},
			form.Item(form.ItemProps{Name: form.Path("line"), Label: "showLine"}, switcher.New(switcher.Props{})),
			form.Item(form.ItemProps{Name: form.Path("icon"), Label: "showIcon"}, switcher.New(switcher.Props{})),
			form.Item(
				form.ItemProps{Name: form.Path("leaf"), Label: "showLeafIcon"},
				segmented.New(segmented.Props[string]{Options: segmented.Values("True", "False", "Custom icon")}),
			),
		),
		antgo.Region(id, render(initial)),
	), nil
}

// Demo: customized-icon
func CustomizedIcon() templ.Component {
	nodes := []tree.Node{{
		Key:   "0-0",
		Title: content.Text("parent 1"),
		Icon:  content.Text("☺"),
		Children: []tree.Node{
			{Key: "0-0-0", Title: content.Text("leaf"), Icon: content.Text("☻")},
			{Key: "0-0-1", Title: content.Text("leaf"), Icon: content.Text("☹")},
		},
	}}
	return tree.New(tree.Props[string]{
		ShowIcon:            option.Some(true),
		TreeData:            nodes,
		DefaultExpandAll:    true,
		DefaultSelectedKeys: option.Some([]string{"0-0-0"}),
		SwitcherIcon:        content.Text("⌄"),
	})
}

// Demo: directory
func Directory() templ.Component {
	var nodes []tree.Node
	for _, index := range []string{"0", "1"} {
		parent := tree.Node{Key: "0-" + index, Title: content.Text("parent " + index)}
		for _, leaf := range []string{"0", "1"} {
			parent.Children = append(
				parent.Children,
				tree.Node{
					Key:    parent.Key.(string) + "-" + leaf,
					Title:  content.Text("leaf " + index + "-" + leaf),
					IsLeaf: option.Some(true),
				},
			)
		}
		nodes = append(nodes, parent)
	}
	return tree.NewDirectory(tree.Props[string]{TreeData: nodes, Multiple: true, DefaultExpandAll: true})
}

// Demo: switcher-icon
func SwitcherIcon() templ.Component {
	return tree.New(tree.Props[string]{
		TreeData:            family(),
		SwitcherIcon:        content.Text("⌄"),
		ShowLine:            true,
		DefaultExpandedKeys: option.Some([]string{"0-0-0"}),
	})
}

// Demo: virtual-scroll
func VirtualScroll() templ.Component {
	return tree.New(tree.Props[string]{
		TreeData:         branches("0", 2, 10, 10),
		DefaultExpandAll: true,
		Height:           option.Some(233.0),
		Virtual:          option.Some(true),
		TitleRender: func(n tree.Node) content.Node {
			return content.View(element.New("span", element.Props{Attrs: templ.Attributes{"title": n.Key.(string)}}, antgo.Text(n.Title.TextValue())))
		},
	})
}

// Demo: scroll-to
func ScrollTo() templ.Component {
	ref := tree.NewRef("tree-scroll-demo")
	expanded := state.New("tree-scroll-expanded", []string{})
	path := []string{"0", "0-1", "0-1-1", "0-1-1-1", "0-1-1-1-1"}
	root := tree.Node{Key: "0", Title: content.Text("0"), Children: branches("0", 3, 2, 2)}
	return stack(
		buttonFor("scrollTo: 0-1-1-1-1", state.Set(expanded, path), ref.ScrollTo(tree.ScrollOptions{Key: "0-1-1-1-1", Align: "top"})),
		tree.New(tree.Props[string]{Ref: ref, BindExpanded: state.Bind(expanded), Height: option.Some(200.0), TreeData: []tree.Node{root}}),
	)
}

// Demo: block-node
func BlockNode() templ.Component {
	root := tree.Node{
		Key:   "0",
		Title: content.Text("parent"),
		Children: []tree.Node{
			{Key: "0-0", Title: content.Text("child 1"), Disabled: true},
			{Key: "0-1", Title: content.Text("child 2"), DisableCheckbox: true},
		},
	}
	return tree.New(tree.Props[string]{
		TreeData:            []tree.Node{root},
		Checkable:           true,
		BlockNode:           option.Some(true),
		DefaultExpandAll:    true,
		DefaultSelectedKeys: option.Some([]string{"0-1"}),
	})
}

// Demo: style-class
func StyleClass() templ.Component {
	resolve := func(info semantic.Info) semantic.Slots {
		if !info.Props.(tree.Props[string]).Checkable {
			return semantic.Slots{Styles: semantic.Styles{"root": {"border": "2px solid #E5D9F2", "border-radius": "4px", "padding": "8px"}}}
		}
		return semantic.Slots{}
	}
	return stack(
		tree.New(tree.Props[string]{
			TreeData:  family(),
			Checkable: true,
			Styles: semantic.Styles{
				"root":      {"padding": "8px", "border": "2px solid #d9d9d9"},
				"item":      {"margin": "2px 0"},
				"itemTitle": {"font-size": "14px"},
			},
		}),
		tree.New(tree.Props[string]{
			TreeData:            family(),
			DefaultExpandedKeys: option.Some([]string{"0-0-0", "0-0-1"}),
			DefaultSelectedKeys: option.Some([]string{"0-0-1"}),
			ResolveSemantic:     resolve,
		}),
	)
}

func buttonFor(label string, actions ...event.Action) templ.Component {
	return button.New(button.Props{OnClick: event.Do[button.Click](actions...)}, antgo.Text(label))
}

func stack(items ...templ.Component) templ.Component {
	return flex.New(flex.Props{Orientation: flex.Vertical, Gap: 16}, items...)
}
