package modal

import (
	"bytes"
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/skeleton"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/modalstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"io"
	"math"
	"slices"
	"strings"
)

type view struct {
	InitialStyle                                                                          string
	RenderMode                                                                            string
	Preview, Mask                                                                         bool
	ID, Prefix, Theme, CSSVar, Hash, Config, StateKey, Base, PanelBase, WrapBase, TitleID string
	HasTitle, HasFooter, Closable, CloseDisabled, Rendered, Method                        bool
	Attrs, BodyAttrs, WrapAttrs, MaskAttrs, CloseAttrs                                    templ.Attributes
	State                                                                                 protocol.SemanticState
	Title, Body, Footer, CloseIcon                                                        templ.Component
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("modal-static")
		return nil
	})
}
func New(props Props, children ...templ.Component) templ.Component {
	frozen, nodes := clone(props), slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(frozen)
		ctx, actual := render.Children(ctx, nodes)
		if p.Bind.IsSet() && p.Open.IsSet() {
			return fmt.Errorf("modal: Bind and Open are exclusive")
		}
		if p.FooterRender != nil && p.Footer.IsSet() {
			return fmt.Errorf("modal: Footer and FooterRender are exclusive")
		}
		for _, node := range []content.Node{p.Title, p.Body, p.Footer, p.OkText, p.CancelText, p.CloseIcon} {
			if err := node.Validate(); err != nil {
				return err
			}
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Modal
		if defaults == nil {
			defaults = &config.ModalConfig{}
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		stable := p.ID
		if p.Ref.ID() != "" {
			if stable != "" && stable != p.Ref.ID() {
				return fmt.Errorf("modal: ID and Ref disagree")
			}
			stable = p.Ref.ID()
		}
		id, err := scope.InstanceID(ctx, stable, "modal", p.Key)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "modal", p.PrefixCls)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		mask, blur, maskClosable, err := configuration.ResolveOverlayMask("modal", p.Mask, defaults.Mask, p.MaskClosable)
		if err != nil {
			return err
		}
		close, err := mergedClose(p, defaults)
		if err != nil {
			return err
		}
		closeLabel, err := settings.Locale.Text("global", "close")
		if err != nil {
			return err
		}
		if _, exists := close.attrs["aria-label"]; !exists {
			close.attrs["aria-label"] = closeLabel
		}
		inline, selector, err := target(p.GetContainer, settings.PopupContainer)
		if err != nil {
			return err
		}
		states, err := semantics(ctx, p, defaults, mask, maskClosable)
		if err != nil {
			return err
		}
		resolved, err := configuration.CurrentStyle(ctx)
		if err != nil {
			return err
		}
		hash := resolved.Hash
		zero := resolved.ZeroRuntime
		if !zero && render.FragmentID(ctx) == "" {
			if err = modalstyles.Register(scope.RequireSharedStyle, prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls, themeID, resolved.Token); err != nil {
				return err
			}
		}
		css, err := semanticstyles.OwnedCSSPriority(id, states, 8)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		open, binding, codec, err := binding(ctx, p)
		if err != nil {
			return err
		}
		width, responsive, err := dimensions(p.Width)
		if err != nil {
			return err
		}
		height, err := dimension(p.Height)
		if err != nil {
			return err
		}
		if p.MousePosition != nil && (math.IsNaN(p.MousePosition.X) || math.IsNaN(p.MousePosition.Y) || math.IsInf(p.MousePosition.X, 0) || math.IsInf(p.MousePosition.Y, 0)) {
			return fmt.Errorf("modal: mouse position must be finite")
		}
		var zIndex *float64
		if n, ok := p.ZIndex.Get(); ok {
			if math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
				return fmt.Errorf("modal: finite zIndex required")
			}
			zIndex = &n
		}
		focus := FocusableConfig{}
		if defaults.Focusable != nil {
			focus = *defaults.Focusable
		}
		if p.Focusable != nil {
			if p.Focusable.Trap.IsSet() {
				focus.Trap = p.Focusable.Trap
			}
			if p.Focusable.FocusTriggerAfterClose.IsSet() {
				focus.FocusTriggerAfterClose = p.Focusable.FocusTriggerAfterClose
			}
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		onOk, err := control.Event(ctx, p.OnOk)
		if err != nil {
			return err
		}
		onCancel, err := control.Event(ctx, p.OnCancel)
		if err != nil {
			return err
		}
		after, err := control.Event(ctx, p.AfterOpenChange)
		if err != nil {
			return err
		}
		afterClose, err := control.Event(ctx, p.AfterClose)
		if err != nil {
			return err
		}
		var onClosableClose, afterClosableClose *protocol.Binding
		switch v := p.Closable.(type) {
		case ClosableConfig:
			onClosableClose, err = control.Event(ctx, v.OnClose)
			if err == nil {
				afterClosableClose, err = control.Event(ctx, v.AfterClose)
			}
		case *ClosableConfig:
			if v != nil {
				onClosableClose, err = control.Event(ctx, v.OnClose)
				if err == nil {
					afterClosableClose, err = control.Event(ctx, v.AfterClose)
				}
			}
		}
		if err != nil {
			return err
		}
		transition := p.TransitionName.Or(settings.PrefixCls + "-zoom")
		maskTransition := p.MaskTransitionName.Or(settings.PrefixCls + "-fade")
		warnings := []protocol.DevWarning{}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		for _, entry := range []struct {
			on        bool
			old, next string
		}{{p.DestroyOnClose.IsSet(), "destroyOnClose", "destroyOnHidden"}, {p.BodyStyle != nil, "bodyStyle", "styles.body"}, {p.MaskStyle != nil, "maskStyle", "styles.mask"}, {p.FocusTriggerAfterClose.IsSet(), "focusTriggerAfterClose", "focusable.focusTriggerAfterClose"}, {p.MaskClosable.IsSet(), "maskClosable", "mask.closable"}} {
			if entry.on {
				warnings = append(warnings, devwarning.Add(ctx, "Modal", "deprecated", "`"+entry.old+"` is deprecated. Please use `"+entry.next+"` instead.", strict)...)
			}
		}
		centered := p.Centered.Or(defaults.Centered.Or(false))
		wire := map[string]any{"open": open, "width": width, "height": height, "responsiveWidth": responsive, "inline": inline, "containerSelector": selector, "mask": mask, "maskBlur": blur, "maskClosable": maskClosable, "closable": close.enabled, "closeDisabled": close.disabled, "focusTrap": focus.Trap.Or(mask), "focusTriggerAfterClose": focus.FocusTriggerAfterClose.Or(p.FocusTriggerAfterClose.Or(true)), "keyboard": p.Keyboard.Or(true), "scrollLock": p.ScrollLock.Or(true), "forceRender": p.ForceRender, "destroyOnHidden": p.DestroyOnHidden.Or(p.DestroyOnClose.Or(false)), "loading": p.Loading, "confirmLoading": p.ConfirmLoading, "centered": centered, "rtl": settings.Direction == config.RTL, "transitionName": transition, "maskTransitionName": maskTransition, "semantics": states, "events": events, "rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zero, "warnings": warnings}
		if p.methodParent != nil {
			wire["parent"] = map[string]any{"owner": p.methodParent.owner, "key": p.methodParent.key, "okLoadingOverride": p.methodParent.okLoadingOverride, "cancelLoadingOverride": p.methodParent.cancelLoadingOverride}
		}
		if binding != nil {
			wire["binding"], wire["valueCodec"] = binding, codec
		}
		if zIndex != nil {
			wire["zIndex"] = *zIndex
		}
		if p.MousePosition != nil {
			wire["mousePosition"] = map[string]float64{"x": p.MousePosition.X, "y": p.MousePosition.Y}
		}
		for name, value := range map[string]*protocol.Binding{"onOk": onOk, "onCancel": onCancel, "afterOpenChange": after, "afterClose": afterClose, "onClosableClose": onClosableClose, "afterClosableClose": afterClosableClose} {
			if value != nil {
				wire[name] = value
			}
		}
		encoded, err := protocol.Marshal("ModalConfig", wire)
		if err != nil {
			return err
		}
		attrs := templ.Attributes{}
		for k, v := range p.Attrs {
			if strings.HasPrefix(k, "data-") {
				attrs[k] = v
			}
		}
		if err = render.Attributes(attrs, "class", "style"); err != nil {
			return err
		}
		attrs, err = render.NativeAttributes(attrs)
		if err != nil {
			return err
		}
		nativeAttrs := []templ.Attributes{}
		for _, a := range []templ.Attributes{p.BodyAttrs, p.WrapAttrs, p.MaskAttrs} {
			a, err = render.NativeAttributes(a)
			if err != nil {
				return err
			}
			if err = render.Attributes(a, "class", "style"); err != nil {
				return err
			}
			nativeAttrs = append(nativeAttrs, a)
		}
		mode, err := render.ResolveMode(p.RenderMode, settings.RenderMode, render.PreferBrowser)
		if err != nil {
			return fmt.Errorf("modal: %w", err)
		}
		preview := mode == rendering.Server && open && render.FragmentID(ctx) == "" && !scope.StylesDeferred()
		v := view{RenderMode: string(mode), Preview: preview, Mask: mask, ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, Config: string(encoded), StateKey: render.StateKey(stable, p.Key), Base: templ.Classes(prefix+"-root", templ.KV(p.RootClass, p.RootClass != "")).String(), PanelBase: templ.Classes(prefix, p.Class, defaults.Class).String(), WrapBase: templ.Classes(prefix+"-wrap", p.WrapClass, templ.KV(prefix+"-centered", centered), templ.KV(prefix+"-wrap-rtl", settings.Direction == config.RTL)).String(), HasTitle: p.Title.Truthy(), Closable: close.enabled, CloseDisabled: close.disabled, State: states[0], Attrs: attrs, BodyAttrs: nativeAttrs[0], WrapAttrs: nativeAttrs[1], MaskAttrs: nativeAttrs[2], CloseAttrs: close.attrs, Rendered: p.ModalRender != nil}
		if preview {
			v.State = states[1]
			v.InitialStyle = semanticstyles.ID(id) + "-preview"
			css, err := semanticstyles.PreviewDimension(id, "modal-panel", "width", width)
			if err != nil {
				return err
			}
			if err = scope.RegisterStyle(v.InitialStyle, id+":preview", css); err != nil {
				return err
			}
		}
		v.Method = p.methodParent != nil
		if v.HasTitle {
			v.TitleID = id + "-title"
		}
		v.Title = renderNode(id, "title", p.Title)
		v.HasFooter = !p.Loading && p.Footer.Kind() != "null"
		v.Footer = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			component, _, err := footer(ctx, p, id)
			if err != nil {
				return err
			}
			return component.Render(ctx, w)
		})
		if close.icon.IsSet() {
			v.CloseIcon = renderNode(id, "close", close.icon)
		} else {
			v.CloseIcon = icons.Builtin("close", templ.Attributes{"class": prefix + "-close-icon"})
		}
		if p.Loading {
			v.Body = skeleton.New(skeleton.Props{ID: id + "-skeleton", Active: true, Title: false, Paragraph: skeleton.ParagraphConfig{Rows: option.Some(4)}, Class: prefix + "-body-skeleton"})
		} else {
			v.Body = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				if err := renderNode(id, "body", p.Body).Render(ctx, w); err != nil {
					return err
				}
				return render.Group(actual...).Render(context.WithValue(ctx, roleKey{}, contentContext{id, "body"}), w)
			})
		}
		origin := once("Modal Origin", containerTemplate(v))
		var panel templ.Component = origin.Component()
		if p.ModalRender != nil {
			node := p.ModalRender(RenderInfo{Origin: origin})
			if err = node.Validate(); err != nil {
				return err
			}
			panel = contents.Render(node, nil)
		}
		var b bytes.Buffer
		done := func() {}
		if !preview {
			done = scope.DeferStyles()
		}
		err = panel.Render(compact.With(control.WithoutField(control.WithoutStatus(ctx)), nil), &b)
		done()
		if err != nil {
			return err
		}
		scope.Require("modal")
		return template(v, raw(b.String())).Render(ctx, w)
	})
}
