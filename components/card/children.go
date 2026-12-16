package card

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/render"
	"io"
	"reflect"
	"slices"
)

// Child declares one opaque logical element. Its Go body executes once.
func Child(children ...templ.Component) templ.Component {
	return childSlot{children: slices.Clone(children)}
}

// Value follows React children presence: boolean/null absent, zero/empty text retained.
func Value(value content.Node) templ.Component { return childSlot{value: &value} }

// Fragment flattens declared logical items without counting an extra wrapper.
func Fragment(children ...templ.Component) templ.Component {
	return fragment{children: slices.Clone(children)}
}

type collectionKey struct{}
type collection struct{ nodes []logicalNode }
type logicalNode struct {
	body  templ.Component
	value *content.Node
	grid  bool
}
type childSlot struct {
	children []templ.Component
	value    *content.Node
}
type fragment struct{ children []templ.Component }

func (n logicalNode) present() bool {
	return n.value == nil || logicalPresence(*n.value)
}
func (n logicalNode) Render(ctx context.Context, w io.Writer) error {
	ctx = context.WithValue(ctx, collectionKey{}, (*collection)(nil))
	if n.value != nil {
		return contents.Render(*n.value, nil).Render(ctx, w)
	}
	return n.body.Render(ctx, w)
}
func (s childSlot) Render(ctx context.Context, w io.Writer) error {
	if s.value != nil {
		if e := s.value.Validate(); e != nil {
			return e
		}
	}
	body := append(slices.Clone(s.children), templ.GetChildren(ctx))
	ctx = templ.ClearChildren(ctx)
	n := logicalNode{body: render.Group(body...), value: s.value}
	if c, _ := ctx.Value(collectionKey{}).(*collection); c != nil {
		c.nodes = append(c.nodes, n)
		return nil
	}
	return n.Render(ctx, w)
}
func (f fragment) Render(ctx context.Context, w io.Writer) error {
	slot := templ.GetChildren(ctx)
	ctx = templ.ClearChildren(ctx)
	for _, n := range f.children {
		if n != nil {
			if e := n.Render(ctx, w); e != nil {
				return e
			}
		}
	}
	return slot.Render(ctx, w)
}
func collect(ctx context.Context, children []templ.Component, slot templ.Component) ([]logicalNode, error) {
	nodes := []logicalNode{}
	var add func(templ.Component) error
	add = func(v templ.Component) error {
		if v == nil {
			return nil
		}
		if f, ok := v.(fragment); ok {
			for _, n := range f.children {
				if e := add(n); e != nil {
					return e
				}
			}
			return nil
		}
		if s, ok := v.(childSlot); ok {
			if s.value != nil {
				if e := s.value.Validate(); e != nil {
					return e
				}
				nodes = append(nodes, logicalNode{value: s.value})
			} else {
				nodes = append(nodes, logicalNode{body: render.Group(s.children...)})
			}
			return nil
		}
		grid := false
		if n, ok := v.(cardNode); ok {
			grid = n.kind == "grid"
		}
		nodes = append(nodes, logicalNode{body: v, grid: grid})
		return nil
	}
	for _, n := range children {
		if e := add(n); e != nil {
			return nil, e
		}
	}
	c := &collection{}
	var raw bytes.Buffer
	if e := slot.Render(context.WithValue(ctx, collectionKey{}, c), &raw); e != nil {
		return nil, e
	}
	if raw.Len() > 0 {
		return nil, fmt.Errorf("card: templ slots require New, Grid, Meta, Child, Value or Fragment declarations")
	}
	nodes = append(nodes, c.nodes...)
	result := []logicalNode{}
	for _, n := range nodes {
		if n.present() {
			result = append(result, n)
		}
	}
	return result, nil
}

func logicalPresence(n content.Node) bool {
	return n.Kind() != "" && n.Kind() != "null" && n.Kind() != "bool"
}

func isNop(c templ.Component) bool {
	v := reflect.ValueOf(c)
	return v.Kind() == reflect.Func && v.Pointer() == reflect.ValueOf(templ.NopComponent).Pointer()
}
