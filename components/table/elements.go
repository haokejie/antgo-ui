package table

import (
	"context"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"io"
	"maps"

	"github.com/a-h/templ"
)

func nativeElement(slot element.Renderer, tag, parent string, attrs templ.Attributes, projected ...templ.Attributes) templ.Component {
	for _, values := range projected {
		maps.Copy(attrs, values)
	}
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		body := templ.GetChildren(ctx)
		ctx = templ.ClearChildren(ctx)
		if slot == nil {
			return element.HTML(tag)(attrs, body).Render(ctx, w)
		}
		return contents.NativeSlot("table.Components", parent, []string{tag}, slot, attrs, body).Render(ctx, w)
	})
}
