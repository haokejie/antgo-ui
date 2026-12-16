package image

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/imagestyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"io"
)

// PreviewGroup 不输出可见包裹；后代 Image 通过请求上下文登记到同一预览来源。
func PreviewGroup(props GroupProps, children ...templ.Component) templ.Component {
	frozen := cloneGroup(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneGroup(frozen)
		ctx, children = render.Children(ctx, children)
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		result, err := config.Current(ctx)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "image", p.PreviewPrefixCls)
		if err != nil {
			return err
		}
		if p.PrefixCls != "" {
			prefix = p.PrefixCls
		}
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("image: group ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		id, err := scope.InstanceID(ctx, p.ID, "image", p.Key)
		if err != nil {
			return err
		}
		q, err := groupPreview(p.Preview)
		if err != nil {
			return err
		}
		if q.CountRender != nil && q.renderer == nil {
			return fmt.Errorf("image: CountRender requires an explicit renderer (NewGroupRenderer)")
		}
		defaults := settings.Image
		if defaults == nil {
			defaults = &config.ImageConfig{}
		}
		var inheritedMask any
		if defaults.Preview != nil {
			inheritedMask = defaults.Preview.Mask
		}
		q.CloseIcon = inheritCloseIcon(q.CloseIcon, defaults)
		normal, popup, err := groupSemantics(ctx, p, defaults, q)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, result.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		wire, err := baseConfig(ctx, q.Preview, prefix, prefix+"-preview", settings.PrefixCls, settings.IconPrefixCls, hash, result.Effective.ZeroRuntime.Or(false), settings.Direction == config.RTL, settings.PopupContainer, inheritedMask, normal, popup)
		if err != nil {
			return err
		}
		wire["kind"] = "group"
		wire["customCount"] = q.CountRender != nil
		wire["previewRootClass"] = ""
		current, controlled, binding, codec, err := resolve(ctx, q.Current, q.BindCurrent, float64(0))
		if err != nil {
			return err
		}
		if !finite(current) {
			return fmt.Errorf("image: group Current must be finite")
		}
		wire["current"] = current
		wire["currentControlled"] = controlled
		if binding != nil {
			wire["currentBinding"] = binding
			wire["currentCodec"] = codec
		}
		wire["itemsDeclared"] = p.Items != nil
		items := []protocol.ImageItem{}
		for _, item := range p.Items {
			if err = url(item.Src); err != nil {
				return err
			}
			items = append(items, protocol.ImageItem{Src: item.Src, Attrs: attrs(item)})
		}
		wire["items"] = items
		if x := pointer(p.Fallback); x != nil {
			if err = url(*x); err != nil {
				return err
			}
			wire["fallback"] = *x
		}
		delete(wire, "onOpenChange")
		delete(wire, "onVisibleChange")
		if b, e := control.Event(ctx, q.OnOpenChange); e != nil {
			return e
		} else if b != nil {
			wire["onOpenChange"] = b
		}
		if !q.OnOpenChange.IsSet() {
			if b, e := control.Event(ctx, q.OnVisibleChange); e != nil {
				return e
			} else if b != nil {
				wire["onVisibleChange"] = b
			}
		}
		if b, e := control.Event(ctx, q.OnChange); e != nil {
			return e
		} else if b != nil {
			wire["onChange"] = b
		}
		var initial ssrLayout
		if err = run(ctx, "prepareSSR", map[string]any{"id": id, "config": wire}, &initial); err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id+"-preview"), id+"-preview", initial.PreviewCSS); err != nil {
			return err
		}
		if _, err = configuration.TokenConsumer(ctx, "Image"); err != nil {
			return err
		}
		if !result.Effective.ZeroRuntime.Or(false) && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(imagestyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), imagestyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); err != nil {
				return err
			}
		}
		payload, err := protocol.Marshal("ImageConfig", wire)
		if err != nil {
			return err
		}
		v := view{ID: id, Prefix: prefix, PreviewPrefix: prefix + "-preview", Theme: theme, Hash: hash, CSSVar: settings.CSSVar.Key, Config: string(payload), StateKey: render.StateKey(p.ID, p.Key), Group: true, State: normal[0]}
		v.Bank = previewBank(v, q.Preview, ImageInfo{}, settings.IconPrefixCls, settings.Direction == config.RTL)
		scope.Require("image")
		if err = render.Group(children...).Render(context.WithValue(ctx, groupKey{}, id), w); err != nil {
			return err
		}
		return previewRoot(v, q.Preview).Render(ctx, w)
	})
}
