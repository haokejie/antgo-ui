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

func hasResponsiveArrows(points []Breakpoint) bool {
	for _, point := range points {
		if point.Arrows.Or(false) {
			return true
		}
	}
	return false
}

func prepareArrow(ctx context.Context, scope *render.Scope, v view, next bool, raw any) (templ.Component, error) {
	if raw == nil {
		return nil, nil
	}
	if !v.Native.Arrows {
		defer scope.DeferStyles()()
	}
	disabled := v.Native.PreviousDisabled
	if next {
		disabled = v.Native.NextDisabled
	}
	classes := templ.Classes("slick-arrow", templ.KV("slick-prev", !next), templ.KV("slick-next", next), templ.KV("slick-disabled", disabled)).String()
	attrs := templ.Attributes{"type": "button", "class": classes, "data-role": "none", "aria-label": arrowLabel(v, next), "aria-disabled": strconv.FormatBool(disabled), "data-antgo-carousel-arrow": arrowName(next), "data-antgo-carousel-custom-arrow": "true"}
	root := element.HTML("button")
	var body templ.Component
	switch item := raw.(type) {
	case content.Node:
		if err := item.Validate(); err != nil {
			return nil, err
		}
		if !item.Renderable() {
			return nil, nil
		}
		body = contents.Render(item, nil)
	case templ.Component:
		body = item
	case element.Renderer:
		root = item
	case func(templ.Attributes, templ.Component) templ.Component:
		root = item
	default:
		return nil, fmt.Errorf("carousel: arrow requires content or an element.Renderer")
	}
	if root == nil {
		return nil, fmt.Errorf("carousel: nil arrow renderer")
	}
	node := contents.NativeSlot("carousel: custom arrow", "div", []string{"button"}, root, attrs, body)
	var out bytes.Buffer
	if err := node.Render(control.WithoutField(ctx), &out); err != nil {
		return nil, err
	}
	return templ.Raw(out.String()), nil
}
