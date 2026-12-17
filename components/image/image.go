package image

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/imagestyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"io"
)

type groupKey struct{}
type view struct {
	ID, Prefix, PreviewPrefix, Hash, CSSVar, Theme, Config, StateKey, RootBase, ImageBase string
	Attrs, ImageAttrs                                                                     templ.Attributes
	State                                                                                 protocol.SemanticState
	Body, Bank                                                                            templ.Component
	Group, Progress                                                                       bool
	Percent                                                                               *float64
}

func New(props Props, _ ...templ.Component) templ.Component {
	frozen := cloneProps(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(frozen)
		ctx = templ.ClearChildren(ctx)
		if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
			return err
		}
		nativeAttrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if nativeAttrs == nil {
			nativeAttrs = templ.Attributes{}
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Image
		if defaults == nil {
			defaults = &config.ImageConfig{}
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "image", p.PrefixCls)
		if err != nil {
			return err
		}
		if p.Ref.id != "" {
			if p.ID != "" && p.ID != p.Ref.id {
				return fmt.Errorf("image: ID and Ref disagree")
			}
			p.ID = p.Ref.id
		}
		id, err := scope.InstanceID(ctx, p.ID, "image", p.Key)
		if err != nil {
			return err
		}
		q, enabled, err := preview(p.Preview)
		if err != nil {
			return err
		}
		if err = url(p.Src); err != nil {
			return err
		}
		fallback := p.Fallback
		if !fallback.IsSet() || fallback.IsNull() {
			fallback = defaults.Fallback
		}
		if x, ok := fallback.Get(); ok {
			if err = url(x); err != nil {
				return err
			}
		}
		var inheritedMask any
		if defaults.Preview != nil {
			inheritedMask = defaults.Preview.Mask
		}
		q.CloseIcon = inheritCloseIcon(q.CloseIcon, defaults)
		progress := false
		placeholder := content.Node{}
		placeholderTrue := false
		var percentage *float64
		var progressRender func(ProgressInfo) content.Node
		switch v := p.Placeholder.(type) {
		case nil:
		case bool:
			placeholderTrue = v
		case content.Node:
			placeholder = v
			placeholderTrue = v.Kind() == "bool" && v.BoolValue()
			if p.Src == "" && v.Truthy() {
				progress = true
			}
		case Placeholder:
			if v.Progress != nil {
				progress = true
				progressRender = v.Progress.Render
				if n, ok := v.Progress.Percent.Get(); ok {
					if finite(n) {
						percentage = &n
					}
				}
			}
		default:
			return fmt.Errorf("image: invalid Placeholder")
		}
		width, wCSS, err := dimension(p.Width)
		if err != nil {
			return err
		}
		height, hCSS, err := dimension(p.Height)
		if err != nil {
			return err
		}
		normal, popup, err := semantics(ctx, p, defaults, p.ClassNames, p.Styles, p.ResolveSemantic, q, false, progress, p.Style, p.WrapperStyle, wCSS, hCSS)
		if err != nil {
			return err
		}
		v := view{ID: id, Prefix: prefix, PreviewPrefix: p.PreviewPrefixCls, Theme: theme, Attrs: nativeAttrs, State: normal[0], StateKey: render.StateKey(p.ID, p.Key), Progress: progress}
		if v.PreviewPrefix == "" {
			v.PreviewPrefix = prefix + "-preview"
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		v.Hash = hash
		v.CSSVar = settings.CSSVar.Key
		v.RootBase = templ.Classes(prefix, p.RootClass, prefix+"-css-var").String()
		v.ImageBase = templ.Classes(prefix+"-img", p.Class, defaults.Class, hash, templ.KV(prefix+"-img-placeholder", placeholderTrue)).String()
		wire, err := baseConfig(ctx, q, prefix, v.PreviewPrefix, settings.PrefixCls, settings.IconPrefixCls, hash, resolved.Effective.ZeroRuntime.Or(false), settings.Direction == config.RTL, settings.PopupContainer, inheritedMask, normal, popup)
		if err != nil {
			return err
		}
		wire["src"] = p.Src
		wire["width"] = width
		wire["height"] = height
		wire["imageAttrs"] = attrs(source(p))
		wire["preview"] = enabled
		wire["cover"] = false
		wire["placeholder"] = placeholderTrue
		wire["customPlaceholder"] = customPlaceholder(placeholder)
		wire["kind"] = "image"
		wire["previewRootClass"] = p.RootClass
		if x := pointer(p.Alt); x != nil {
			wire["alt"] = *x
		}
		if x := pointer(fallback); x != nil {
			wire["fallback"] = *x
		}
		if groupID, ok := ctx.Value(groupKey{}).(string); ok && !progress {
			wire["groupId"] = groupID
		}
		coverEnabled, placement, coverNode, err := cover(q.Cover)
		if err != nil {
			return err
		}
		if old, ok := q.Mask.(content.Node); ok && old.Kind() == "view" {
			coverEnabled = true
			coverNode = old
		}
		wire["cover"] = enabled && coverEnabled
		wire["coverPlacement"] = placement
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		wire["events"] = events
		for _, entry := range []struct {
			name    string
			binding func() (any, error)
		}{{"onClick", func() (any, error) { return control.Event(ctx, p.OnClick) }}, {"onKeyDown", func() (any, error) { return control.Event(ctx, p.OnKeyDown) }}, {"onError", func() (any, error) { return control.Event(ctx, p.OnError) }}, {"onLoad", func() (any, error) { return control.Event(ctx, p.OnLoad) }}} {
			b, e := entry.binding()
			if e != nil {
				return e
			}
			if b != (*protocol.Binding)(nil) {
				wire[entry.name] = b
			}
		}
		if progress {
			v.Attrs = templ.Attributes{}
			wire["kind"] = "progress"
			wire["preview"] = false
			if percentage != nil {
				wire["progressPercent"] = *percentage
			}
			v.RootBase = templ.Classes(prefix, prefix+"-progress-wrapper", p.RootClass, p.Class, defaults.Class, prefix+"-css-var").String()
		}
		var initial ssrLayout
		if err = run(ctx, "prepareSSR", map[string]any{"id": id, "config": wire}, &initial); err != nil {
			return err
		}
		v.Percent = initial.Percent
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, initial.CSS); err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id+"-preview"), id+"-preview", initial.PreviewCSS); err != nil {
			return err
		}
		if _, err = configuration.TokenConsumer(ctx, "Image"); err != nil {
			return err
		}
		if !resolved.Effective.ZeroRuntime.Or(false) && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(imagestyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), imagestyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); err != nil {
				return err
			}
		}
		payload, err := protocol.Marshal("ImageConfig", wire)
		if err != nil {
			return err
		}
		v.Config = string(payload)
		if progress {
			v.Body = progressBody(v, placeholder, progressRender)
		} else {
			imageAttrs := templ.Attributes{}
			for _, a := range attrs(source(p)) {
				var raw any
				if err = decodeAttr(a.Value, &raw); err != nil {
					return err
				}
				imageAttrs[a.Name] = raw
			}
			if p.Src != "" {
				imageAttrs["src"] = p.Src
			}
			if p.Width != nil {
				imageAttrs["width"] = p.Width
			}
			if p.Height != nil {
				imageAttrs["height"] = p.Height
			}
			v.ImageAttrs = imageAttrs
			v.Body = render.Group(imgTemplate(v), placeholderBody(v, placeholder), coverBody(v, enabled && coverEnabled, placement, coverNode))
			if enabled {
				nativeAttrs["role"] = "button"
				if value, ok := nativeAttrs["tabindex"]; !ok || value == nil {
					nativeAttrs["tabindex"] = "0"
				}
				if value, ok := nativeAttrs["aria-label"]; !ok || value == nil {
					if x, ok := p.Alt.Get(); ok {
						nativeAttrs["aria-label"] = x
					}
				}
			}
		}
		if !progress {
			v.Bank = previewBank(v, q, ImageInfo{Src: q.Src.Or(p.Src), Alt: pointer(q.Alt), Width: p.Width, Height: p.Height}, settings.IconPrefixCls, settings.Direction == config.RTL)
		}
		scope.Require("image")
		return previewRoot(v, q).Render(ctx, w)
	})
}
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		s, e := render.FromContext(ctx)
		if e == nil {
			s.Require("image-static")
		}
		return e
	})
}
func baseConfig(ctx context.Context, p Preview, prefix, previewPrefix, rootPrefix, iconPrefix, hash string, zero, rtl bool, inheritedContainer string, inheritedMask any, normal, popup []protocol.SemanticState) (map[string]any, error) {
	declared := p.Open
	if !declared.IsSet() || declared.IsNull() {
		declared = p.Visible
	}
	if declared.IsNull() {
		declared = option.Value[bool]{}
	}
	open, controlled, binding, valueCodec, err := resolve(ctx, declared, p.Bind, false)
	if err != nil {
		return nil, err
	}
	inline, selector, err := target(p.GetContainer, inheritedContainer)
	if err != nil {
		return nil, err
	}
	enabled, blur, closable, err := mask(p.Mask, inheritedMask)
	if err != nil {
		return nil, err
	}
	for _, n := range []float64{p.ScaleStep.Or(.5), p.MinScale.Or(1), p.MaxScale.Or(50), p.ZIndex.Or(0)} {
		if !finite(n) {
			return nil, fmt.Errorf("image: preview numeric configuration must be finite")
		}
	}
	if x, ok := p.Src.Get(); ok {
		if err = url(x); err != nil {
			return nil, err
		}
	}
	close := p.CloseIcon.Kind() != "null" && !(p.CloseIcon.Kind() == "bool" && !p.CloseIcon.BoolValue())
	wire := map[string]any{"kind": "image", "rootPrefix": rootPrefix, "iconPrefix": iconPrefix, "hashClass": hash, "previewPrefix": previewPrefix, "zeroRuntime": zero, "rtl": rtl, "src": "", "width": protocol.ComputedValue{Kind: "undefined"}, "height": protocol.ComputedValue{Kind: "undefined"}, "imageAttrs": []protocol.ImageAttribute{}, "items": []protocol.ImageItem{}, "itemsDeclared": false, "preview": true, "open": open, "openControlled": controlled, "current": float64(0), "currentControlled": false, "inline": inline, "cover": false, "coverPlacement": "center", "placeholder": false, "customPlaceholder": false, "closeIcon": close, "customImage": p.ImageRender != nil, "customActions": p.ActionsRender != nil, "customCount": false, "scaleStep": p.ScaleStep.Or(.5), "minScale": p.MinScale.Or(1), "maxScale": p.MaxScale.Or(50), "wheel": p.Wheel.Or(true), "movable": p.Movable.Or(true), "focusTrap": p.FocusTrap.Or(true), "mask": enabled, "maskBlur": blur, "maskClosable": closable, "motionName": p.MotionName.Or(prefix + "-preview-fade"), "previewRootClass": p.RootClass, "semantics": normal, "previewSemantics": popup, "events": []protocol.DOMListener{}, "warnings": []protocol.DevWarning{}}
	if p.BindScaleStep.IsSet() {
		step, _, source, _, err := resolve(ctx, p.ScaleStep, p.BindScaleStep, 0.5)
		if err != nil {
			return nil, err
		}
		if err = control.ValidateNumberBinding(ctx, source, "image"); err != nil {
			return nil, err
		}
		if !finite(step) || step <= 0 {
			return nil, fmt.Errorf("image: bound ScaleStep must be positive")
		}
		wire["scaleStep"], wire["scaleStepBinding"] = step, source
	}
	if p.renderer != nil {
		wire["renderer"], err = p.renderer.wire(ctx)
		if err != nil {
			return nil, err
		}
	}
	if binding != nil {
		wire["binding"] = binding
		wire["valueCodec"] = valueCodec
	}
	if selector != nil {
		wire["containerSelector"] = *selector
	}
	if n, ok := p.ZIndex.Get(); ok {
		wire["zIndex"] = n
	}
	if x := pointer(p.Src); x != nil {
		wire["previewSrc"] = *x
	}
	if x := pointer(p.Alt); x != nil {
		wire["previewAlt"] = *x
	}
	click, err := control.Event(ctx, p.OnOpenChange)
	if err != nil {
		return nil, err
	}
	if click != nil {
		wire["onOpenChange"] = click
	}
	legacy, err := control.Event(ctx, p.OnVisibleChange)
	if err != nil {
		return nil, err
	}
	if legacy != nil && !p.OnOpenChange.IsSet() {
		wire["onVisibleChange"] = legacy
	}
	after, err := control.Event(ctx, p.AfterOpenChange)
	if err != nil {
		return nil, err
	}
	if after != nil {
		wire["afterOpenChange"] = after
	}
	transform, err := control.Event(ctx, p.OnTransform)
	if err != nil {
		return nil, err
	}
	if transform != nil {
		wire["onTransform"] = transform
	}
	return wire, nil
}
