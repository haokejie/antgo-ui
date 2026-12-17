package image

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/render"
	"io"
	"strconv"
)

func decodeAttr(raw []byte, out any) error { return json.Unmarshal(raw, out) }
func renderNode(owner, part string, node content.Node) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return contents.Render(node, nil).Render(context.WithValue(ctx, roleKey{}, role{owner, part}), w)
	})
}
func origin(owner, part string, component templ.Component) content.Node {
	used := false
	return content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if used {
			return fmt.Errorf("image: Origin %s used more than once", part)
		}
		used = true
		return component.Render(context.WithValue(ctx, roleKey{}, role{owner, part}), w)
	}))
}
func customPlaceholder(node content.Node) bool {
	return node.Renderable() && node.Kind() != "bool"
}
func placeholderBody(v view, node content.Node) templ.Component {
	if !customPlaceholder(node) {
		return templ.NopComponent
	}
	return placeholderTemplate(v, renderNode(v.ID, "placeholder", node))
}
func coverBody(v view, enabled bool, placement string, node content.Node) templ.Component {
	if !enabled {
		return templ.NopComponent
	}
	return coverTemplate(v, placement, renderNode(v.ID, "cover", node))
}
func progressBody(v view, placeholder content.Node, renderer func(ProgressInfo) content.Node) templ.Component {
	rail := templ.Component(templ.NopComponent)
	if v.Percent != nil {
		rail = progressRail(v)
	}
	body := render.Group(rail, progressIndicator(v))
	if renderer != nil {
		var percent *float64
		if v.Percent != nil {
			n := *v.Percent
			percent = &n
		}
		body = renderNode(v.ID, "progress.render", renderer(ProgressInfo{Origin: origin(v.ID, "progress.origin", rail), Percent: percent}))
	}
	if placeholder.Truthy() {
		body = renderNode(v.ID, "placeholder", placeholder)
	}
	return progressTemplate(v, body)
}
func previewBank(v view, p Preview, info ImageInfo, iconPrefix string, rtl bool) templ.Component {
	if p.renderer != nil {
		p.ImageRender, p.ActionsRender = nil, nil
	}
	return previewPartsBank(v, p, info, iconPrefix, rtl, nil, nil)
}

func previewPartsBank(v view, p Preview, info ImageInfo, iconPrefix string, rtl bool, frame *previewFrame, count func(float64, float64) content.Node) templ.Component {
	transform, current, total := Transform{Scale: 1}, 0, 1
	if frame != nil {
		transform, current, total = frame.Transform, frame.Current, frame.Total
	}
	image := templ.Component(previewImage(v))
	if p.ImageRender != nil {
		image = renderNode(v.ID, "preview.image", p.ImageRender(RenderInfo{Origin: origin(v.ID, "preview.image.origin", image), Image: info, Transform: transform, Current: current, Total: total}))
	}
	actions := templ.Component(actionsTemplate(v, iconPrefix))
	if p.ActionsRender != nil {
		actions = renderNode(v.ID, "preview.actions", p.ActionsRender(ActionsInfo{Origin: origin(v.ID, "preview.actions.origin", actions), Image: info, Transform: transform, Current: current, Total: total}))
	}
	close := templ.Component(icons.Builtin("close", nil))
	if p.CloseIcon.Truthy() && p.CloseIcon.Kind() != "bool" {
		close = renderNode(v.ID, "preview.close", p.CloseIcon)
	}
	prev, next := "left", "right"
	if rtl {
		prev, next = next, prev
	}
	out := []templ.Component{}
	for _, r := range []struct {
		part string
		node templ.Component
	}{{"image", image}, {"actions", actions}, {"close", close}, {"prev", icons.Builtin(prev, nil)}, {"next", icons.Builtin(next, nil)}} {
		out = append(out, sourceTemplate(templ.Attributes{"data-antgo-image-slot": r.part, "data-antgo-image-owner": v.ID}, r.node))
	}
	if count != nil {
		out = append(out, sourceTemplate(templ.Attributes{"data-antgo-image-slot": "count", "data-antgo-image-owner": v.ID}, renderNode(v.ID, "preview.count", count(float64(current+1), float64(total)))))
	}
	return render.Group(out...)
}
func actions(v view, iconPrefix string) templ.Component {
	out := []templ.Component{}
	for _, r := range []struct{ action, icon string }{{"flipY", "swap"}, {"flipX", "swap"}, {"rotateLeft", "rotate-left"}, {"rotateRight", "rotate-right"}, {"zoomOut", "zoom-out"}, {"zoomIn", "zoom-in"}} {
		out = append(out, actionTemplate(v, r.action, icons.Builtin(r.icon, nil)))
	}
	return render.Group(out...)
}
func progressValue(v view) string {
	if v.Percent == nil {
		return ""
	}
	return strconv.FormatFloat(*v.Percent, 'f', -1, 64) + "%"
}

func progressNumber(v view) string {
	if v.Percent == nil {
		return ""
	}
	return strconv.FormatFloat(*v.Percent, 'f', -1, 64)
}
