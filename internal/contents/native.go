package contents

import (
	"bytes"
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/element"
	"io"
	"maps"
	"slices"
	"strings"

	"github.com/a-h/templ"
	"golang.org/x/net/html"
	"golang.org/x/net/html/atom"
)

// NativeSlot renders an application factory once and checks the single native
// root before its bytes are published. The caller supplies the actual HTML
// parent for parsing roles such as table rows and cells.
func NativeSlot(name, parent string, tags []string, factory element.Renderer, attrs templ.Attributes, child templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		origin := child
		renderCount := 0
		if child != nil {
			origin = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				renderCount++
				if renderCount != 1 {
					return fmt.Errorf("%s: native content rendered twice", name)
				}
				return child.Render(ctx, w)
			})
		}
		rendered := factory(maps.Clone(attrs), origin)
		if rendered == nil {
			return fmt.Errorf("%s: missing native element", name)
		}
		var body bytes.Buffer
		if err := rendered.Render(ctx, &body); err != nil {
			return err
		}
		if child != nil && renderCount != 1 {
			return fmt.Errorf("%s: native content must be rendered once", name)
		}
		nodes, err := html.ParseFragment(bytes.NewReader(body.Bytes()), &html.Node{
			Type: html.ElementNode, Data: parent, DataAtom: atom.Lookup([]byte(parent)),
		})
		if err != nil {
			return err
		}
		var root *html.Node
		for _, node := range nodes {
			if node.Type == html.CommentNode || node.Type == html.TextNode && strings.TrimSpace(node.Data) == "" {
				continue
			}
			if root != nil || node.Type != html.ElementNode || node.Namespace != "" {
				return fmt.Errorf("%s: expected one native HTML element", name)
			}
			root = node
		}
		if root == nil || len(tags) > 0 && !slices.Contains(tags, root.Data) {
			return fmt.Errorf("%s: invalid native element", name)
		}
		actual := make(map[string]string, len(root.Attr))
		for _, attr := range root.Attr {
			actual[attr.Key] = attr.Val
		}
		for key, raw := range attrs {
			value, verify := raw.(string)
			if !verify || (key != "id" && key != "role" && !strings.HasPrefix(key, "data-antgo-")) {
				continue
			}
			if got, ok := actual[key]; !ok || got != value {
				return fmt.Errorf("%s: native root must forward %s", name, key)
			}
		}
		_, err = body.WriteTo(w)
		return err
	})
}
