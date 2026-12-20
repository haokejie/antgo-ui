package drawer

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/skeleton"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/drawerstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"io"
	"math"
	"slices"
	"strings"

	"github.com/a-h/templ"
)

type view struct {
	InitialStyle                                                                                     string
	RenderMode                                                                                       string
	Preview, Mask                                                                                    bool
	ID, Prefix, Theme, CSSVar, Hash, Config, StateKey, Base, SectionBase, Class, TitleID, CloseLabel string
	Consumer, Header, HasTitle, HasExtra, HasFooter, Closable, CloseDisabled                         bool
	ClosePlacement                                                                                   string
	Attrs, DataAttrs, CloseAttrs                                                                     templ.Attributes
	State                                                                                            protocol.SemanticState
	Title, Extra, Footer, CloseIcon, Body                                                            templ.Component
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("drawer-static")
		return nil
	})
}
func New(props Props, children ...templ.Component) templ.Component {
	frozen, nodes := clone(props), slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(frozen)
		ctx, actual := render.Children(ctx, nodes)
		if p.Bind.IsSet() && p.Open.IsSet() {
			return fmt.Errorf("drawer: Bind and Open are exclusive")
		}
		if p.Placement == "" {
			p.Placement = Right
		}
		if p.Placement != Left && p.Placement != Right && p.Placement != Top && p.Placement != Bottom {
			return fmt.Errorf("drawer: invalid placement")
		}
		for _, n := range []content.Node{p.Title, p.Extra, p.Footer, p.CloseIcon} {
			if err := n.Validate(); err != nil {
				return err
			}
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if err = render.Attributes(attrs, "id", "class", "style", "role"); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Drawer
		if defaults == nil {
			defaults = &config.DrawerConfig{}
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		stable := p.ID
		if p.Ref.ID() != "" {
			if stable != "" && stable != p.Ref.ID() {
				return fmt.Errorf("drawer: ID and Ref disagree")
			}
			stable = p.Ref.ID()
		}
		id, err := scope.InstanceID(ctx, stable, "drawer", p.Key)
		if err != nil {
			return err
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "drawer", p.PrefixCls)
		if err != nil {
			return err
		}
		consumer, err := configuration.TokenConsumer(ctx, "Drawer")
		if err != nil {
			return err
		}
		mask, blur, maskClosable, err := configuration.ResolveOverlayMask("drawer", p.Mask, defaults.Mask, p.MaskClosable)
		if err != nil {
			return err
		}
		close, err := mergedClose(p, defaults)
		if err != nil {
			return err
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
			if err = scope.RequireSharedStyle(drawerstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), func() string {
				return drawerstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)
			}); err != nil {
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
		open, binding, valueCodec, err := binding(ctx, p)
		if err != nil {
			return err
		}
		enabled, resize, err := resizeConfig(p.Resizable)
		if err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		onClose, err := control.Event(ctx, p.OnClose)
		if err != nil {
			return err
		}
		after, err := control.Event(ctx, p.AfterOpenChange)
		if err != nil {
			return err
		}
		onResize, err := control.Event(ctx, resize.OnResize)
		if err != nil {
			return err
		}
		onStart, err := control.Event(ctx, resize.OnResizeStart)
		if err != nil {
			return err
		}
		onEnd, err := control.Event(ctx, resize.OnResizeEnd)
		if err != nil {
			return err
		}
		pushDistance, inherited, err := push(p.Push)
		if err != nil {
			return err
		}
		dimensions := make([]protocol.ComputedValue, 4)
		defaultSize := p.DefaultSize
		if defaultSize == nil {
			defaultSize = 378
		}
		for i, value := range []any{p.Size, defaultSize, p.Width, p.Height} {
			dimensions[i], err = dimension(value)
			if err != nil {
				return err
			}
		}
		var maxSize, zIndex *float64
		for _, entry := range []struct {
			value option.Value[float64]
			dest  **float64
		}{{p.MaxSize, &maxSize}, {p.ZIndex, &zIndex}} {
			if n, ok := entry.value.Get(); ok {
				if math.IsNaN(n) || math.IsInf(n, 0) || math.Abs(n) > 9007199254740991 {
					return fmt.Errorf("drawer: finite safe dimension required")
				}
				*entry.dest = &n
			}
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
		warnings := []protocol.DevWarning{}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		for _, old := range []struct {
			on        bool
			old, next string
		}{{p.DestroyOnClose.IsSet(), "destroyOnClose", "destroyOnHidden"}, {p.Width != nil, "width", "size"}, {p.Height != nil, "height", "size"}, {p.HeaderStyle != nil, "headerStyle", "styles.header"}, {p.BodyStyle != nil, "bodyStyle", "styles.body"}, {p.FooterStyle != nil, "footerStyle", "styles.footer"}, {p.ContentWrapperStyle != nil, "contentWrapperStyle", "styles.wrapper"}, {p.MaskStyle != nil, "maskStyle", "styles.mask"}, {p.DrawerStyle != nil, "drawerStyle", "styles.section"}, {p.ClassNames["content"] != "" || p.Styles["content"] != nil, "classNames.content and styles.content", "classNames.section and styles.section"}} {
			if old.on {
				warnings = append(warnings, devwarning.Add(ctx, "Drawer", "deprecated", "`"+old.old+"` is deprecated. Please use `"+old.next+"` instead.", strict)...)
			}
		}
		wire := protocol.DrawerConfig{Open: open, Binding: binding, ValueCodec: valueCodec, Placement: string(p.Placement), Size: dimensions[0], DefaultSize: dimensions[1], Width: dimensions[2], Height: dimensions[3], MaxSize: maxSize, ZIndex: zIndex, Inline: inline, ContainerSelector: selector, Mask: mask, MaskBlur: blur, MaskClosable: maskClosable, Closable: close.enabled, CloseDisabled: close.disabled, ClosePlacement: close.placement, AutoFocus: p.AutoFocus.Or(true), FocusTrap: focus.Trap.Or(!inline && mask), FocusTriggerAfterClose: focus.FocusTriggerAfterClose.Or(true), Keyboard: p.Keyboard.Or(true), ForceRender: p.ForceRender, DestroyOnHidden: p.DestroyOnHidden.Or(p.DestroyOnClose.Or(false)), Loading: p.Loading, Resizable: enabled, PushDistance: pushDistance, PushInherited: inherited, Semantics: states, Events: events, OnClose: onClose, AfterOpenChange: after, OnResize: onResize, OnResizeStart: onStart, OnResizeEnd: onEnd, RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, HashClass: hash, ZeroRuntime: zero, Warnings: warnings}
		encoded, err := protocol.Marshal("DrawerConfig", wire)
		if err != nil {
			return err
		}
		base := prefix + " " + prefix + "-" + string(p.Placement) + " " + p.RootClass
		if !mask {
			base += " no-mask"
		}
		if settings.Direction == config.RTL {
			base += " " + prefix + "-rtl"
		}
		mode, err := render.ResolveMode(p.RenderMode, settings.RenderMode, render.PreferBrowser)
		if err != nil {
			return fmt.Errorf("drawer: %w", err)
		}
		preview := mode == rendering.Server && open && render.FragmentID(ctx) == "" && !scope.StylesDeferred()
		v := view{RenderMode: string(mode), Preview: preview, Mask: mask, ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Hash: hash, Config: string(encoded), StateKey: render.StateKey(stable, p.Key), Base: strings.TrimSpace(base), SectionBase: strings.TrimSpace(prefix + "-section " + defaults.Class + " " + p.Class), Class: strings.TrimSpace(p.RootClass + " " + states[0].ClassNames["root"]), Consumer: consumer, HasTitle: p.Title.Renderable(), HasExtra: p.Extra.Renderable(), HasFooter: p.Footer.Renderable(), Header: p.Title.Renderable() || p.Extra.Renderable() || close.enabled, Closable: close.enabled, CloseDisabled: close.disabled, ClosePlacement: close.placement, State: states[0], Attrs: templ.Attributes{}, DataAttrs: templ.Attributes{}, CloseAttrs: close.attrs, CloseLabel: "Close"}
		if preview {
			v.State = states[1]
			v.InitialStyle = semanticstyles.ID(id) + "-preview"
			side := p.Placement == Left || p.Placement == Right
			property, legacy := "height", wire.Height
			if side {
				property, legacy = "width", wire.Width
			}
			size := wire.Size
			if size.Kind == "undefined" || size.Kind == "null" {
				size = legacy
			}
			if size.Kind == "undefined" || size.Kind == "null" {
				size = wire.DefaultSize
			}
			css, err := semanticstyles.PreviewDimension(id, "drawer-wrapper", property, size)
			if err != nil {
				return err
			}
			if err = scope.RegisterStyle(v.InitialStyle, id+":preview", css); err != nil {
				return err
			}
		}
		closeLabel, err := settings.Locale.Text("global", "close")
		if err != nil {
			return err
		}
		v.CloseLabel = closeLabel
		if v.HasTitle {
			v.TitleID = id + "-title"
		}
		for key, value := range attrs {
			if strings.HasPrefix(key, "data-") {
				v.DataAttrs[key] = value
			} else {
				v.Attrs[key] = value
			}
		}
		v.Title = renderNode(id, "title", p.Title)
		v.Extra = renderNode(id, "extra", p.Extra)
		v.Footer = renderNode(id, "footer", p.Footer)
		if close.icon.IsSet() {
			v.CloseIcon = renderNode(id, "close", close.icon)
		} else {
			v.CloseIcon = icons.Builtin("close", nil)
		}
		inner := compact.With(control.WithoutField(control.WithoutStatus(ctx)), nil)
		if p.Loading {
			v.Body = skeleton.New(skeleton.Props{ID: id + "-skeleton", Active: true, Title: false, Paragraph: skeleton.ParagraphConfig{Rows: option.Some(5)}, Class: prefix + "-body-skeleton"})
		} else {
			v.Body = templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				return render.Group(actual...).Render(context.WithValue(ctx, roleKey{}, contentContext{id, "body"}), w)
			})
		}
		adopted := false
		origin := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			if adopted {
				return fmt.Errorf("drawer: Origin may only be adopted once")
			}
			adopted = true
			return sectionTemplate(v).Render(ctx, w)
		}))
		var panel templ.Component = origin.Component()
		if p.DrawerRender != nil {
			node := p.DrawerRender(RenderInfo{Origin: origin})
			if err = node.Validate(); err != nil {
				return err
			}
			panel = contents.Render(node, nil)
		}
		var source bytes.Buffer
		done := func() {}
		if !preview {
			done = scope.DeferStyles()
		}
		err = panel.Render(context.WithValue(inner, roleKey{}, contentContext{Owner: id, Role: "panel"}), &source)
		done()
		if err != nil {
			return err
		}
		scope.Require("drawer")
		return template(v, raw(source.String())).Render(ctx, w)
	})
}
func binding(ctx context.Context, p Props) (bool, *protocol.ValueBinding, *protocol.Codec, error) {
	if !p.Bind.IsSet() {
		return p.Open.Or(false), nil, nil, nil
	}
	raw, current, err := p.Bind.Source(ctx)
	if err != nil {
		return false, nil, nil, err
	}
	wire, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	if err != nil {
		return false, nil, nil, err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return false, nil, nil, err
	}
	model, err := scope.Model(wire.Model)
	if err != nil {
		return false, nil, nil, err
	}
	data, err := codec.Data(model.Codec, model.Initial)
	if err != nil {
		return false, nil, nil, err
	}
	path := make([]any, len(wire.Path))
	for i, part := range wire.Path {
		if err = json.Unmarshal(part, &path[i]); err != nil {
			return false, nil, nil, err
		}
	}
	shape, _, _, err := codec.At(model.Codec, data, path)
	if err != nil {
		return false, nil, nil, err
	}
	if shape.Kind != "boolean" {
		return false, nil, nil, fmt.Errorf("drawer: Bind requires a boolean source")
	}
	return current, &wire, &shape, nil
}
func renderNode(owner, role string, node content.Node) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return contents.Render(node, nil).Render(context.WithValue(ctx, roleKey{}, contentContext{owner, role}), w)
	})
}
func raw(s string) templ.Component {
	return templ.ComponentFunc(func(_ context.Context, w io.Writer) error { _, err := io.WriteString(w, s); return err })
}
func headerSuffix(v view) string {
	if v.Closable && !v.HasTitle && !v.HasExtra {
		return " " + v.Prefix + "-header-close-only"
	}
	return ""
}
func closeSuffix(prefix, position string) string {
	if position == "end" {
		return " " + prefix + "-close-end"
	}
	return ""
}
