package splitter

import (
	"bytes"
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/render"
	"io"
	"reflect"
	"slices"

	"github.com/a-h/templ"
)

type declaration struct {
	props    PanelProps
	children []templ.Component
}
type fragment struct{ children []templ.Component }
type collection struct{ panels []PanelProps }
type collectionKey struct{}

func Panel(props PanelProps, children ...templ.Component) templ.Component {
	return declaration{clonePanel(props), slices.Clone(children)}
}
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
func (p declaration) Render(ctx context.Context, _ io.Writer) error {
	c, _ := ctx.Value(collectionKey{}).(*collection)
	if c == nil {
		return fmt.Errorf("splitter: Panel requires New")
	}
	props := clonePanel(p.props)
	nodes := slices.Clone(p.children)
	if child := templ.GetChildren(ctx); present(child) {
		nodes = append(nodes, child)
	}
	if slices.ContainsFunc(nodes, present) {
		if props.Content.IsSet() {
			return fmt.Errorf("splitter: Panel Content and children are exclusive")
		}
		props.Content = content.View(render.Group(nodes...))
	}
	c.panels = append(c.panels, props)
	return nil
}
func (f fragment) Render(ctx context.Context, _ io.Writer) error {
	if c, _ := ctx.Value(collectionKey{}).(*collection); c == nil {
		return fmt.Errorf("splitter: Fragment requires New")
	}
	for _, node := range f.children {
		if err := collectNode(templ.ClearChildren(ctx), node); err != nil {
			return err
		}
	}
	return collectNode(templ.ClearChildren(ctx), templ.GetChildren(ctx))
}
func collectNode(ctx context.Context, node templ.Component) error {
	if !present(node) {
		return nil
	}
	var out bytes.Buffer
	if err := node.Render(ctx, &out); err != nil {
		return err
	}
	if out.Len() != 0 {
		return fmt.Errorf("splitter: children must declare Panel or Fragment")
	}
	return nil
}
func collect(ctx context.Context, nodes []templ.Component, slot templ.Component) ([]PanelProps, error) {
	c := &collection{panels: []PanelProps{}}
	ctx = context.WithValue(templ.ClearChildren(ctx), collectionKey{}, c)
	for _, node := range nodes {
		if err := collectNode(ctx, node); err != nil {
			return nil, err
		}
	}
	if err := collectNode(ctx, slot); err != nil {
		return nil, err
	}
	return c.panels, nil
}

type Role struct {
	Owner string
	Kind  string
	Index int
}
type roleKey struct{}

// ContentRole 标识面板或每根分隔条的实际Go内容位置，重复icon可据此分配独立ID。
func ContentRole(ctx context.Context) (Role, bool) {
	role, ok := ctx.Value(roleKey{}).(Role)
	return role, ok
}
