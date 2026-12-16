package menu

import (
	"bytes"
	"context"
	"fmt"
	"io"
	"reflect"
	"slices"

	"github.com/a-h/templ"
)

type childDeclaration struct {
	item     Item
	children []templ.Component
	err      error
}

type childFragment struct{ children []templ.Component }
type childCollection struct{ items []Item }
type childCollectionKey struct{}

// Child 声明一个菜单项；Label 由 Item.Label 提供，子声明组成 Item.Children。
// 已声明的 Item.Children 优先于嵌套声明，包括显式空切片。
func Child(item Item, children ...templ.Component) templ.Component {
	frozen, err := cloneItem(item, map[*Item]bool{})
	return childDeclaration{item: frozen, children: slices.Clone(children), err: err}
}

// Fragment 将多个菜单声明组合在一起，不创建额外菜单项。
func Fragment(children ...templ.Component) templ.Component {
	return childFragment{children: slices.Clone(children)}
}

func childPresent(node templ.Component) bool {
	if node == nil {
		return false
	}
	value := reflect.ValueOf(node)
	if (value.Kind() == reflect.Func || value.Kind() == reflect.Pointer) && value.IsNil() {
		return false
	}
	return !(value.Kind() == reflect.Func && value.Pointer() == reflect.ValueOf(templ.NopComponent).Pointer())
}

func (node childDeclaration) Render(ctx context.Context, _ io.Writer) error {
	collector, _ := ctx.Value(childCollectionKey{}).(*childCollection)
	if collector == nil {
		return fmt.Errorf("menu: Child requires New")
	}
	if node.err != nil {
		return node.err
	}
	item, err := cloneItem(node.item, map[*Item]bool{})
	if err != nil {
		return err
	}
	slot := templ.GetChildren(ctx)
	ctx = templ.ClearChildren(ctx)
	if item.Children == nil && (len(node.children) > 0 || childPresent(slot)) {
		item.Children, err = collectChildren(ctx, node.children, slot)
		if err != nil {
			return err
		}
	}
	collector.items = append(collector.items, item)
	return nil
}

func (node childFragment) Render(ctx context.Context, _ io.Writer) error {
	if collector, _ := ctx.Value(childCollectionKey{}).(*childCollection); collector == nil {
		return fmt.Errorf("menu: Fragment requires New")
	}
	slot := templ.GetChildren(ctx)
	ctx = templ.ClearChildren(ctx)
	for _, child := range node.children {
		if err := collectChildNode(ctx, child); err != nil {
			return err
		}
	}
	return collectChildSlot(ctx, slot)
}

func collectChildNode(ctx context.Context, component templ.Component) error {
	if !childPresent(component) {
		return nil
	}
	switch node := component.(type) {
	case childDeclaration:
		return node.Render(ctx, io.Discard)
	case childFragment:
		return node.Render(ctx, io.Discard)
	default:
		return fmt.Errorf("menu: children require Child or Fragment declarations")
	}
}

func collectChildSlot(ctx context.Context, slot templ.Component) error {
	if !childPresent(slot) {
		return nil
	}
	var output bytes.Buffer
	if err := slot.Render(ctx, &output); err != nil {
		return err
	}
	if output.Len() != 0 {
		return fmt.Errorf("menu: templ children require Child or Fragment declarations")
	}
	return nil
}

// collectChildren 只收集声明。调用方先清除自己的 templ children，且 Items 非 nil 时不调用它。
func collectChildren(ctx context.Context, explicit []templ.Component, slot templ.Component) ([]Item, error) {
	collector := &childCollection{items: []Item{}}
	ctx = templ.ClearChildren(context.WithValue(ctx, childCollectionKey{}, collector))
	for _, node := range explicit {
		if err := collectChildNode(ctx, node); err != nil {
			return nil, err
		}
	}
	if err := collectChildSlot(ctx, slot); err != nil {
		return nil, err
	}
	return collector.items, nil
}
