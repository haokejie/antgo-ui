package space

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/render"
	"io"
)

// Child declares one opaque logical element, including an intentionally empty
// fragment. Use Child in templ to identify each item without executing it twice.
func Child(children ...templ.Component) templ.Component {
	return childSlot{children: append([]templ.Component{}, children...)}
}

// Value declares scalar/absent content without disguising it as an opaque element.
func Value(node content.Node) templ.Component { return childSlot{value: &node} }

type childSlot struct {
	children []templ.Component
	value    *content.Node
}
type layoutNode struct {
	ctx   context.Context
	body  templ.Component
	value *content.Node
}
type collectionKey struct{}
type collection struct{ nodes []layoutNode }

func (s childSlot) Render(ctx context.Context, w io.Writer) error {
	body := append([]templ.Component{}, s.children...)
	if s.value != nil {
		if err := validateNode(ctx, *s.value); err != nil {
			return err
		}
	} else {
		body = append(body, templ.GetChildren(ctx))
	}
	ctx = templ.ClearChildren(ctx)
	node := layoutNode{ctx: ctx, body: render.Group(body...), value: s.value}
	if c, _ := ctx.Value(collectionKey{}).(*collection); c != nil {
		c.nodes = append(c.nodes, node)
		return nil
	}
	return node.render(ctx, w)
}
func (n layoutNode) present() bool {
	if n.value == nil {
		return true
	}
	return n.value.Kind() != "" && n.value.Kind() != "null" && n.value.Kind() != "bool" && !(n.value.Kind() == "text" && n.value.TextValue() == "")
}
func (n layoutNode) compactPresent() bool {
	return n.value == nil || (n.value.Kind() != "" && n.value.Kind() != "null" && n.value.Kind() != "bool")
}
func (n layoutNode) render(ctx context.Context, w io.Writer) error {
	ctx = context.WithValue(ctx, collectionKey{}, (*collection)(nil))
	if n.value != nil {
		return contents.Render(*n.value, nil).Render(ctx, w)
	}
	return n.body.Render(ctx, w)
}
func validateNode(ctx context.Context, n content.Node) error {
	if err := n.Validate(); err != nil {
		return err
	}
	if n.Kind() == "builtin" {
		return fmt.Errorf("space: use a Go view for consumer-owned builtin images")
	}
	if n.Kind() == "ref" {
		return contents.Registry(ctx).Validate(n.Reference())
	}
	return nil
}
func collect(ctx context.Context, children []templ.Component, slot templ.Component, compactMode bool) ([]layoutNode, error) {
	nodes := []layoutNode{}
	for _, child := range children {
		if child == nil {
			n := content.Null()
			nodes = append(nodes, layoutNode{ctx: ctx, value: &n})
			continue
		}
		if s, ok := child.(childSlot); ok {
			if s.value != nil {
				if err := validateNode(ctx, *s.value); err != nil {
					return nil, err
				}
				nodes = append(nodes, layoutNode{ctx: ctx, value: s.value})
			} else {
				nodes = append(nodes, layoutNode{ctx: ctx, body: render.Group(s.children...)})
			}
		} else {
			nodes = append(nodes, layoutNode{ctx: ctx, body: child})
		}
	}
	c := &collection{}
	slotCtx := ctx
	if compactMode {
		if state := compact.Current(ctx); state != nil {
			for _, node := range nodes {
				if node.compactPresent() {
					state.First = false
					break
				}
			}
			slotCtx = compact.With(ctx, state)
		}
	}
	var raw bytes.Buffer
	if err := slot.Render(context.WithValue(slotCtx, collectionKey{}, c), &raw); err != nil {
		return nil, err
	}
	if len(c.nodes) > 0 && raw.Len() > 0 {
		return nil, fmt.Errorf("space: do not mix Child/Value declarations and unmarked templ output")
	}
	nodes = append(nodes, c.nodes...)
	if raw.Len() > 0 {
		nodes = append(nodes, layoutNode{ctx: ctx, body: templ.Raw(raw.String())})
	}
	return nodes, nil
}
func rootPresent(nodes []layoutNode) bool {
	if len(nodes) == 0 {
		return false
	}
	if len(nodes) > 1 {
		return true
	}
	n := nodes[0]
	return n.value == nil || (n.value.Kind() != "" && n.value.Kind() != "null")
}
