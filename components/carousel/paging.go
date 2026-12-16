package carousel

import (
	"bytes"
	"context"
	"fmt"
	"strconv"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/render"
)

// The number of dots depends on the grouped slides and the active breakpoint.
// Prepare each index once, keeping extra controls dormant until needed.
func preparePaging(ctx context.Context, scope *render.Scope, p Props, v *view, count int) error {
	if count == 0 || (p.CustomPaging == nil && p.AppendDots == nil) {
		return nil
	}
	active := len(v.Native.Dots)
	if count < active {
		return fmt.Errorf("carousel: inconsistent paging layout")
	}
	live := active
	if active == 0 {
		live = count
	}
	items := make([]templ.Component, count)
	for i := range count {
		attrs := templ.Attributes{"data-antgo-carousel-dot": strconv.Itoa(i)}
		root := element.HTML("button")
		child := contents.Render(content.Text(strconv.Itoa(i+1)), nil)
		if p.CustomPaging != nil {
			root = p.CustomPaging(i)
			if root == nil {
				return fmt.Errorf("carousel: custom paging returned a nil renderer at %d", i)
			}
			child = nil
		}
		items[i] = contents.NativeSlot("carousel: custom paging", "li", nil, root, attrs, child)
	}
	root := p.AppendDots
	if root == nil {
		root = element.HTML("ul")
	}
	attrs := templ.Attributes{"class": v.DotsClass, "data-antgo-carousel-dots": ""}
	wrapped := contents.NativeSlot("carousel: append dots", "div", nil, root, attrs, pageItems(items[:live], 0, v.Native.Dots))
	prepare := func(node templ.Component, dormant bool) (templ.Component, error) {
		if dormant {
			defer scope.DeferStyles()()
		}
		var b bytes.Buffer
		if err := node.Render(control.WithoutField(ctx), &b); err != nil {
			return nil, err
		}
		return templ.Raw(b.String()), nil
	}
	var err error
	v.Paging, err = prepare(wrapped, active == 0)
	if err != nil {
		return err
	}
	if live < count {
		v.ExtraPages, err = prepare(pageItems(items[live:], live, v.Native.Dots), true)
	}
	return err
}
