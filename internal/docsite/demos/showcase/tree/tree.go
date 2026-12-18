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
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/icons"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"net/http"
	"strconv"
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
func Search() templ.Component {
	nodes := branches("0", 2, 3, 2)
	query := state.New("tree-search-query", "")
	expanded := state.New("tree-search-expanded", []string{})
	// 预先列出各分支的后代，浏览器只展开命中节点的祖先。
	descendants := map[string][]string{}
	var branches []string
	var index func([]tree.Node) []string
	index = func(nodes []tree.Node) []string {
		var keys []string
		for _, node := range nodes {
			key := node.Key.(string)
			children := index(node.Children)
			if len(children) > 0 {
				branches = append(branches, key)
				descendants[key] = children
			}
			keys = append(append(keys, key), children...)
		}
		return keys
	}
	index(nodes)
	term := expr.Get(expr.Values(), expr.Literal("value"))
	children := expr.Get(expr.Literal(descendants), expr.Item())
	hits := expr.Filter(children, expr.Call("includes", expr.Item(), term))
	keys := expr.Filter(expr.Literal(branches), expr.Boolean(expr.Call("length", hits)))
	change := state.Update(expanded, expr.If(expr.Boolean(term), keys, expr.Array()))
	return stack(
		input.New(input.Props{Placeholder: "Search", Bind: state.Bind(query), OnChange: event.Do[input.Change](change), AllowClear: true}),
		tree.New(tree.Props[string]{ID: "tree-search-preview", TreeData: nodes, BindExpanded: state.Bind(expanded), BindHighlight: state.Bind(query)}),
	)
}

// Demo: line
func Line() templ.Component {
	line, icon := state.New("tree-line", true), state.New("tree-icon", false)
	leaf := state.New("tree-leaf", "file")
	options := []segmented.Option[string]{
		{Value: "file", Label: content.Text("True")}, {Value: "line", Label: content.Text("False")}, {Value: "custom", Label: content.Text("Custom icon")},
	}
	return antgo.Group(
		form.New(form.Props[struct{}]{ID: "tree-line-options"},
			form.Item(form.ItemProps{Label: "showLine"}, switcher.New(switcher.Props{Bind: state.Bind(line)})),
			form.Item(form.ItemProps{Label: "showIcon"}, switcher.New(switcher.Props{Bind: state.Bind(icon)})),
			form.Item(form.ItemProps{Label: "showLeafIcon"}, segmented.New(segmented.Props[string]{Bind: state.Bind(leaf), Options: options}))),
		tree.New(tree.Props[string]{TreeData: family(), Icon: content.View(icons.CarryOutOutlined()), ShowIconWhen: state.Truth(icon),
			ShowLine:            tree.LineConfig{VisibleWhen: state.Truth(line), BindLeafIcon: state.Bind(leaf), ShowLeafIcon: content.View(icons.CheckOutlined())},
			DefaultExpandedKeys: option.Some([]string{"0-0-0"})}))
}

// Demo: customized-icon
func CustomizedIcon() templ.Component {
	nodes := []tree.Node{{
		Key:   "0-0",
		Title: content.Text("parent 1"),
		Icon:  content.View(icons.SmileOutlined()),
		Children: []tree.Node{
			{Key: "0-0-0", Title: content.Text("leaf"), Icon: content.View(icons.MehOutlined())},
			{Key: "0-0-1", Title: content.Text("leaf"), Icon: content.View(icons.FrownOutlined())},
		},
	}}
	return tree.New(tree.Props[string]{
		ShowIcon:            option.Some(true),
		TreeData:            nodes,
		DefaultExpandAll:    true,
		DefaultSelectedKeys: option.Some([]string{"0-0-0"}),
		SwitcherIcon:        content.View(icons.DownOutlined()),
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
		SwitcherIcon:        content.View(icons.DownOutlined()),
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
