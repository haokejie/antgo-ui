package list

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/render"
	"io"
	"reflect"
	"slices"
)

type valueChild struct{ node content.Node }
type fragment struct{ children []templ.Component }

// Value 声明一个逻辑标量子项，使 Item 能按原生规则判断字符串与兄弟节点。
func Value(n content.Node) templ.Component { return valueChild{n} }
func (v valueChild) Render(ctx context.Context, w io.Writer) error {
	return contents.Render(v.node, nil).Render(ctx, w)
}
func Fragment(children ...templ.Component) templ.Component { return fragment{slices.Clone(children)} }
func (f fragment) Render(ctx context.Context, w io.Writer) error {
	ctx, nodes := render.Children(ctx, f.children)
	return render.Group(nodes...).Render(ctx, w)
}
func childFacts(nodes []templ.Component) (count int, hasString bool) {
	for _, node := range nodes {
		if node == nil || isNop(node) {
			continue
		}
		switch n := node.(type) {
		case fragment:
			a, b := childFacts(n.children)
			count += a
			hasString = hasString || b
		case valueChild:
			if n.node.IsNullish() || n.node.Kind() == "bool" {
				continue
			}
			count++
			hasString = hasString || n.node.Kind() == "text"
		default:
			count++
		}
	}
	return
}
func isNop(c templ.Component) bool {
	v := reflect.ValueOf(c)
	return v.IsValid() && v.Kind() == reflect.Func && v.Pointer() == reflect.ValueOf(templ.NopComponent).Pointer()
}

type listContext struct {
	grid   bool
	layout Layout
}
type listKey struct{}

func withList(ctx context.Context, g bool, l Layout) context.Context {
	return context.WithValue(ctx, listKey{}, listContext{g, l})
}
