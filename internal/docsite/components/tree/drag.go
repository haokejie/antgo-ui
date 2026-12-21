package treedemo

import (
	"context"
	"errors"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/tree"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/option"
	"net/http"
	"slices"
)

type branch struct {
	ID     string `json:"id"`
	Parent string `json:"parent"`
}
type hierarchy struct {
	Order []branch `json:"order"`
}

func nodesOf(h hierarchy, parent string) []tree.Node {
	var nodes []tree.Node
	for _, b := range h.Order {
		if b.Parent == parent {
			nodes = append(nodes, tree.Node{Key: b.ID, Title: content.Text(b.ID), Data: h, Children: nodesOf(h, b.ID)})
		}
	}
	return nodes
}

func move(h hierarchy, e tree.DropInfo[string]) error {
	if e.DragNode == nil || len(h.Order) > 30 {
		return errors.New("invalid tree drop")
	}
	index := func(id string) int { return slices.IndexFunc(h.Order, func(b branch) bool { return b.ID == id }) }
	from, to := index(e.DragNode.Key), index(e.Node.Key)
	if from < 0 || to < 0 || from == to {
		return errors.New("invalid move")
	}
	moved, target := h.Order[from], h.Order[to]
	moved.Parent = target.ID
	if e.DropToGap {
		moved.Parent = target.Parent
		if !e.Node.DragOverGapTop {
			to++
		}
	} else {
		to++
	}
	h.Order = slices.Delete(h.Order, from, from+1)
	if from < to {
		to--
	}
	h.Order = slices.Insert(h.Order, to, moved)
	seen := map[string]bool{}
	for _, b := range h.Order {
		if seen[b.ID] || b.ID == "" {
			return errors.New("duplicate node")
		}
		seen[b.ID] = true
		for i := 0; b.Parent != ""; i++ {
			p := index(b.Parent)
			if p < 0 || i >= len(h.Order) {
				return errors.New("invalid parent")
			}
			b = h.Order[p]
		}
	}
	return nil
}

// Demo: draggable
func Draggable(mux *http.ServeMux, app *antgo.App) (templ.Component, error) {
	const id = "tree-drag-preview"
	var initial hierarchy
	var collect func(string, []tree.Node)
	collect = func(parent string, nodes []tree.Node) {
		for _, node := range nodes {
			id := node.Key.(string)
			initial.Order = append(initial.Order, branch{ID: id, Parent: parent})
			collect(id, node.Children)
		}
	}
	collect("", branches("0", 2, 3, 2))
	var drop event.Binding[tree.DropInfo[string]]
	render := func(h hierarchy) templ.Component {
		return tree.New(tree.Props[string]{
			ID:                  "tree-drag",
			TreeData:            nodesOf(h, ""),
			Draggable:           true,
			BlockNode:           option.Some(true),
			DefaultExpandedKeys: option.Some([]string{"0-0", "0-0-0", "0-0-0-0"}),
			OnDrop:              drop,
		})
	}
	endpoint, err := event.NewEndpoint[tree.DropInfo[string]](
		"/actions/tree/reorder",
		func(_ context.Context, e tree.DropInfo[string]) (event.Result, error) {
			var h hierarchy
			if err := e.Node.Data.Decode(&h); err != nil {
				return event.Result{}, err
			}
			if err := move(h, e); err != nil {
				return event.Result{}, err
			}
			return event.Result{Fragments: []event.Fragment{event.Replace(id, render(h))}}, nil
		},
		event.WithRegions(id),
	)
	if err != nil {
		return nil, err
	}
	drop = endpoint.Binding()
	mux.Handle(endpoint.Path(), app.EventHandler(endpoint))
	return antgo.Region(id, render(initial)), nil
}
