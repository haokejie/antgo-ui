package timeline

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

type child struct {
	item     Item
	children []templ.Component
}
type fragment struct{ children []templ.Component }
type collection struct{ items []Item }
type collectionKey struct{}

// Child declares a legacy Timeline.Item without rendering its content early.
// Prefer Props.Items for new code; an explicit empty Items slice overrides children.
func Child(item Item, children ...templ.Component) templ.Component {
	return child{cloneItem(item), slices.Clone(children)}
}

// Fragment groups legacy item declarations without creating an extra item.
func Fragment(children ...templ.Component) templ.Component { return fragment{slices.Clone(children)} }

func (node child) Render(ctx context.Context, _ io.Writer) error {
	collector, _ := ctx.Value(collectionKey{}).(*collection)
	if collector == nil {
		return fmt.Errorf("timeline: Child requires New")
	}
	item := cloneItem(node.item)
	body := slices.Clone(node.children)
	if slot := templ.GetChildren(ctx); present(slot) {
		body = append(body, slot)
	}
	if len(body) > 0 {
		item.Children = content.View(render.Group(body...))
	}
	collector.items = append(collector.items, item)
	return nil
}

func (node fragment) Render(ctx context.Context, w io.Writer) error {
	slot := templ.GetChildren(ctx)
	ctx = templ.ClearChildren(ctx)
	for _, component := range node.children {
		if err := collectNode(ctx, w, component); err != nil {
			return err
		}
	}
	if present(slot) {
		var output bytes.Buffer
		if err := slot.Render(ctx, &output); err != nil {
			return err
		}
		if output.Len() != 0 {
			return fmt.Errorf("timeline: Fragment requires item declarations")
		}
	}
	return nil
}

func present(component templ.Component) bool {
	if component == nil {
		return false
	}
	value := reflect.ValueOf(component)
	if (value.Kind() == reflect.Func || value.Kind() == reflect.Pointer) && value.IsNil() {
		return false
	}
	if value.Kind() == reflect.Func && value.Pointer() == reflect.ValueOf(templ.NopComponent).Pointer() {
		return false
	}
	return true
}

func collectNode(ctx context.Context, w io.Writer, component templ.Component) error {
	if !present(component) {
		return nil
	}
	switch node := component.(type) {
	case child:
		return node.Render(ctx, w)
	case fragment:
		return node.Render(ctx, w)
	default:
		return fmt.Errorf("timeline: children require Child or Fragment declarations")
	}
}

func collect(ctx context.Context, explicit []templ.Component, slot templ.Component) ([]Item, error) {
	collector := &collection{items: []Item{}}
	ctx = context.WithValue(ctx, collectionKey{}, collector)
	for _, node := range explicit {
		if err := collectNode(ctx, io.Discard, node); err != nil {
			return nil, err
		}
	}
	if present(slot) {
		var output bytes.Buffer
		if err := slot.Render(ctx, &output); err != nil {
			return nil, err
		}
		if output.Len() != 0 {
			return nil, fmt.Errorf("timeline: templ children require Child or Fragment declarations")
		}
	}
	return collector.items, nil
}
