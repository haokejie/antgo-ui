package backtop

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"maps"
)

type childKey struct{}
type childContext struct {
	Owner, Prefix string
	Roots         int
	Styles        []protocol.SemanticStyle
}
type ChildProps struct {
	Class   string
	Attrs   templ.Attributes
	Style   semantic.Style
	Content content.Node
}

// Child将motion class交给一个真实Element根元素。renderer须完整转发attrs；普通Go View不自动克隆或挂假ref。
func Child(renderer element.Renderer, props ChildProps) content.Node {
	p := props
	p.Attrs = maps.Clone(p.Attrs)
	p.Style = maps.Clone(p.Style)
	return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		descriptor, ok := ctx.Value(childKey{}).(*childContext)
		if !ok {
			return fmt.Errorf("backtop: Child must render inside BackTop")
		}
		if renderer == nil {
			return fmt.Errorf("backtop: Child needs a renderer")
		}
		descriptor.Roots++
		if err := p.Content.Validate(); err != nil {
			return err
		}
		if err := render.Attributes(p.Attrs, "class", "style"); err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		attrs["class"] = p.Class
		attrs["data-antgo-backtop-child"] = descriptor.Owner
		attrs["data-antgo-backtop-baseclass"] = p.Class
		if len(p.Style) > 0 {
			style := semanticstyles.OrderedStyle("child", p.Style)
			if err := semanticstyles.Validate([]protocol.SemanticState{{Key: "static", Styles: []protocol.SemanticStyle{style}}}, "child"); err != nil {
				return err
			}
			descriptor.Styles = append(descriptor.Styles, style)
			attrs["data-antgo-semantic-part"] = "child"
			attrs["data-antgo-semantic-part-owner"] = descriptor.Owner
		}
		return renderer(attrs, contents.Render(p.Content, nil)).Render(ctx, w)
	}))
}
func defaultChild() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		descriptor, ok := ctx.Value(childKey{}).(*childContext)
		if !ok {
			return fmt.Errorf("backtop: missing default child context")
		}
		node := Child(element.HTML("div"), ChildProps{Class: descriptor.Prefix + "-content", Content: content.View(defaultIcon(descriptor.Prefix))})
		return contents.Render(node, nil).Render(ctx, w)
	})
}
func defaultIcon(prefix string) templ.Component {
	return iconTemplate(prefix, icons.Builtin("vertical-align-top", nil))
}
