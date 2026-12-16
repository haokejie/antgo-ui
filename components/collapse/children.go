package collapse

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

type panelDeclaration struct {
	props    PanelProps
	children []templ.Component
}
type fragment struct {
	children []templ.Component
	raw      bool
}
type entry struct {
	item             *Item
	raw              templ.Component
	legacy           bool
	disabled         bool
	disabledDeclared bool
}
type collection struct{ entries []entry }
type collectionKey struct{}

// Panel is the legacy child declaration. Prefer Props.Items for new callers.
func Panel(props PanelProps, children ...templ.Component) templ.Component {
	props.Item = cloneItem(props.Item)
	return panelDeclaration{props, slices.Clone(children)}
}
func Fragment(children ...templ.Component) templ.Component {
	return fragment{children: slices.Clone(children)}
}

// Raw retains an ordinary native child in a templ collector without treating it as a panel.
func Raw(children ...templ.Component) templ.Component {
	return fragment{children: slices.Clone(children), raw: true}
}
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
func (node panelDeclaration) Render(ctx context.Context, _ io.Writer) error {
	c, _ := ctx.Value(collectionKey{}).(*collection)
	if c == nil {
		return fmt.Errorf("collapse: Panel requires New")
	}
	props := node.props
	item := cloneItem(props.Item)
	if props.Header.IsSet() {
		item.Label = props.Header
	}
	if props.Children.IsSet() {
		item.Body = props.Children
	}
	children := slices.Clone(node.children)
	if slot := templ.GetChildren(ctx); present(slot) {
		children = append(children, slot)
	}
	if len(children) > 0 {
		item.Body = content.View(render.Group(children...))
	}
	c.entries = append(c.entries, entry{item: &item, legacy: true, disabled: props.Disabled.Or(false), disabledDeclared: props.Disabled.IsSet()})
	return nil
}
func (node fragment) Render(ctx context.Context, w io.Writer) error {
	c, _ := ctx.Value(collectionKey{}).(*collection)
	if c == nil {
		return fmt.Errorf("collapse: Fragment requires New")
	}
	slot := templ.GetChildren(ctx)
	ctx = templ.ClearChildren(ctx)
	if node.raw {
		children := slices.Clone(node.children)
		if present(slot) {
			children = append(children, slot)
		}
		c.entries = append(c.entries, entry{raw: render.Group(children...)})
		return nil
	}
	for _, child := range node.children {
		if err := collectNode(ctx, child); err != nil {
			return err
		}
	}
	if present(slot) {
		var out bytes.Buffer
		if err := slot.Render(ctx, &out); err != nil {
			return err
		}
		if out.Len() != 0 {
			return fmt.Errorf("collapse: templ Fragment uses Panel, Fragment or Raw declarations")
		}
	}
	return nil
}
func collectNode(ctx context.Context, node templ.Component) error {
	if !present(node) {
		return nil
	}
	switch child := node.(type) {
	case panelDeclaration:
		return child.Render(ctx, io.Discard)
	case fragment:
		return child.Render(ctx, io.Discard)
	}
	c, _ := ctx.Value(collectionKey{}).(*collection)
	c.entries = append(c.entries, entry{raw: node})
	return nil
}
func collect(ctx context.Context, items []Item, children []templ.Component) ([]entry, error) {
	if items != nil {
		result := make([]entry, len(items))
		for i, item := range items {
			copy := cloneItem(item)
			result[i] = entry{item: &copy}
		}
		return result, nil
	}
	c := &collection{}
	slot := templ.GetChildren(ctx)
	ctx = templ.ClearChildren(context.WithValue(ctx, collectionKey{}, c))
	for _, child := range children {
		if err := collectNode(ctx, child); err != nil {
			return nil, err
		}
	}
	if present(slot) {
		var out bytes.Buffer
		if err := slot.Render(ctx, &out); err != nil {
			return nil, err
		}
		if out.Len() != 0 {
			return nil, fmt.Errorf("collapse: templ children use Panel, Fragment or Raw declarations")
		}
	}
	return c.entries, nil
}
