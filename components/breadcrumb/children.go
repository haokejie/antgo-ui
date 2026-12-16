package breadcrumb

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/render"
	"io"
	"reflect"
	"slices"
)

type declaration struct {
	item     ItemType
	children []templ.Component
	err      error
}
type fragment struct{ children []templ.Component }
type collection struct{ items []ItemType }
type collectionKey struct{}

// Item is the deprecated child declaration. New collects it once, including templ slots.
// Outside New it emits the native standalone li and optional separator.
func Item(props ItemProps, children ...templ.Component) templ.Component {
	p, err := snapshot(props)
	return declaration{item: p, children: slices.Clone(children), err: err}
}
func Separator(props SeparatorProps, children ...templ.Component) templ.Component {
	return Item(ItemProps{Type: "separator", Key: props.Key, Separator: props.Separator}, children...)
}

// Fragment groups legacy declarations without adding DOM or a breadcrumb item.
func Fragment(children ...templ.Component) templ.Component { return fragment{slices.Clone(children)} }
func present(node templ.Component) bool {
	if node == nil {
		return false
	}
	v := reflect.ValueOf(node)
	if (v.Kind() == reflect.Func || v.Kind() == reflect.Pointer) && v.IsNil() {
		return false
	}
	return !(v.Kind() == reflect.Func && v.Pointer() == reflect.ValueOf(templ.NopComponent).Pointer())
}
func (d declaration) Render(ctx context.Context, w io.Writer) error {
	if d.err != nil {
		return d.err
	}
	p, err := snapshot(d.item)
	if err != nil {
		return err
	}
	ctx, children := render.Children(ctx, d.children)
	if slices.ContainsFunc(children, present) {
		body := render.Group(children...)
		if p.Type == "separator" {
			p.Separator = content.View(body)
		} else {
			p.legacyBody = body
		}
	}
	if c, _ := ctx.Value(collectionKey{}).(*collection); c != nil {
		c.items = append(c.items, p)
		return nil
	}
	return standalone(ctx, w, p)
}
func (f fragment) Render(ctx context.Context, w io.Writer) error {
	c, _ := ctx.Value(collectionKey{}).(*collection)
	if c == nil {
		return fmt.Errorf("breadcrumb: Fragment requires New")
	}
	ctx, nodes := render.Children(ctx, f.children)
	for _, n := range nodes {
		if present(n) {
			if err := n.Render(ctx, w); err != nil {
				return err
			}
		}
	}
	return nil
}
func collect(ctx context.Context, nodes []templ.Component, slot templ.Component) ([]ItemType, error) {
	c := &collection{items: []ItemType{}}
	ctx = context.WithValue(templ.ClearChildren(ctx), collectionKey{}, c)
	for _, n := range nodes {
		if !present(n) {
			continue
		}
		switch n.(type) {
		case declaration, fragment:
			if err := n.Render(ctx, io.Discard); err != nil {
				return nil, err
			}
		default:
			return nil, fmt.Errorf("breadcrumb: children require Item, Separator or Fragment declarations")
		}
	}
	if present(slot) {
		var out bytes.Buffer
		if err := slot.Render(ctx, &out); err != nil {
			return nil, err
		}
		if out.Len() != 0 {
			return nil, fmt.Errorf("breadcrumb: templ children require breadcrumb declarations")
		}
	}
	return c.items, nil
}
