package dropdown

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/components/menu"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/menucontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/dropdownstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"slices"
	"strings"

	"github.com/a-h/templ"
)

type view struct {
	ID, Prefix, Theme, CSSVar, StateKey, Config string
	Consumer                                    bool
	Trigger, Popup                              templ.Component
}

func New(props Props, children ...templ.Component) templ.Component {
	frozen, nodes := cloneProps(props), slices.Clone(children)
	declaredMenu := frozen.preparedMenu
	if declaredMenu == nil && frozen.Menu != nil && frozen.Menu.Items != nil {
		declaredMenu = menu.New(*frozen.Menu)
	}
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(frozen)
		if err := validate(p); err != nil {
			return err
		}
		ctx, actual := render.Children(ctx, nodes)
		if p.Child.IsSet() && slices.ContainsFunc(actual, hasChild) {
			return fmt.Errorf("dropdown: Child and children are exclusive")
		}
		child := p.Child
		if !child.IsSet() {
			child = content.View(render.Group(actual...))
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		consumer, err := configuration.TokenConsumer(ctx, "Dropdown")
		if err != nil {
			return err
		}
		defaults := settings.Dropdown
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		// 原生语义接收声明的open，而非内部非受控open；只补同源默认props。
		raw := cloneProps(p)
		if !raw.MouseEnterDelay.IsSet() {
			raw.MouseEnterDelay = option.Some(.15)
		}
		if !raw.MouseLeaveDelay.IsSet() {
			raw.MouseLeaveDelay = option.Some(.1)
		}
		if !raw.AutoAdjustOverflow.IsSet() {
			raw.AutoAdjustOverflow = option.Some(true)
		}
		state, menuSlots, err := semantics(ctx, raw, defaults)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "dropdown", p.PrefixCls)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		stable := p.ID
		if p.Ref.ID() != "" {
			if stable != "" && stable != p.Ref.ID() {
				return fmt.Errorf("dropdown: ID and Ref disagree")
			}
			stable = p.Ref.ID()
		}
		id, err := scope.InstanceID(ctx, stable, "dropdown", p.Key)
		if err != nil {
			return err
		}
		triggerID, popupID := id+"-trigger", id+"-popup"
		if p.TriggerID != "" {
			triggerID = p.TriggerID
		}
		for _, reserved := range []string{triggerID, popupID} {
			if err = scope.ClaimID(reserved); err != nil {
				return err
			}
		}
		themeID, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		if !zero && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(dropdownstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), dropdownstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); err != nil {
				return err
			}
		}
		css, err := semanticstyles.OwnedCSSPriority(id, []protocol.SemanticState{state}, 8)
		if err != nil {
			return err
		}
		if err = scope.RegisterStyle(semanticstyles.ID(id), id, css); err != nil {
			return err
		}
		open, controlled, binding, openCodec, err := resolveOpen(ctx, p)
		if err != nil {
			return err
		}
		placement := string(p.Placement)
		if placement == "" {
			placement = "bottomLeft"
			if settings.Direction == config.RTL {
				placement = "bottomRight"
			}
			if p.button {
				placement = "bottomRight"
				if settings.Direction == config.RTL {
					placement = "bottomLeft"
				}
			}
		}
		placement = strings.ReplaceAll(placement, "Center", "")
		motion := settings.PrefixCls + "-slide-up"
		for _, entry := range []struct{ prefix, suffix string }{{"top", "down"}, {"left", "right"}, {"right", "left"}} {
			if strings.HasPrefix(string(p.Placement), entry.prefix) {
				motion = settings.PrefixCls + "-slide-" + entry.suffix
			}
		}
		if value, ok := p.TransitionName.Get(); ok {
			motion = value
		}
		triggers := []string{}
		if p.Trigger == nil {
			triggers = append(triggers, "hover")
		} else {
			for _, trigger := range p.Trigger {
				triggers = append(triggers, string(trigger))
			}
		}
		align, err := encodeAlign(p.Align)
		if err != nil {
			return err
		}
		var overflow *protocol.TooltipAlign
		if p.Overflow != nil {
			value, e := encodeAlign(tooltip.Align{Overflow: p.Overflow})
			if e != nil {
				return e
			}
			overflow = &value
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		onChange, err := control.Event(ctx, p.OnOpenChange)
		if err != nil {
			return err
		}
		container := p.PopupContainer
		if container == "" {
			container = settings.PopupContainer
		}
		warnings := []protocol.DevWarning{}
		if p.button {
			warnings = append(warnings, devwarning.Add(ctx, "Dropdown.Button", "deprecated", "`Dropdown.Button` is deprecated. Please use `Space.Compact + Dropdown + Button` instead.", false)...)
		}
		for _, entry := range []struct {
			present   bool
			old, next string
		}{{p.DropdownRender != nil, "dropdownRender", "popupRender"}, {p.DestroyPopupOnHide.IsSet(), "destroyPopupOnHide", "destroyOnHidden"}, {p.OverlayClass.IsSet(), "overlayClassName", "classNames.root"}, {p.OverlayStyle != nil, "overlayStyle", "styles.root"}} {
			if entry.present {
				warnings = append(warnings, devwarning.Add(ctx, "Dropdown", "deprecated", "`"+entry.old+"` is deprecated. Please use `"+entry.next+"` instead.", settings.Warning == nil || settings.Warning.Strict.Or(true))...)
			}
		}
		if strings.Contains(string(p.Placement), "Center") {
			warnings = append(warnings, devwarning.Add(ctx, "Dropdown", "deprecated", "`placement: "+string(p.Placement)+"` is deprecated. Please use `placement: "+placement+"` instead.", settings.Warning == nil || settings.Warning.Strict.Or(true))...)
		}
		wire := protocol.DropdownConfig{TriggerId: triggerID, PopupId: popupID, Open: open, Controlled: controlled, Binding: binding, OpenCodec: openCodec, Disabled: p.Disabled.Or(false), AutoFocus: p.AutoFocus, Arrow: p.Arrow.Or(false), PointAtCenter: p.PointAtCenter, Triggers: triggers, Placement: placement, MotionName: motion, OpenClass: p.OpenClass.Or(prefix + "-open"), EnterDelay: p.MouseEnterDelay.Or(.15) * 1000, LeaveDelay: p.MouseLeaveDelay.Or(.1) * 1000, Destroy: p.DestroyOnHidden.Or(p.DestroyPopupOnHide.Or(false)), ForceRender: p.ForceRender, Align: align, Adjust: p.AutoAdjustOverflow.Or(true), Overflow: overflow, Container: container, RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, HashClass: hash, ZeroRuntime: zero, Rtl: settings.Direction == config.RTL, RootClass: templ.Classes(p.OverlayClass.Or(""), p.RootClass, defaults.Class).String(), Semantics: []protocol.SemanticState{state}, Events: events, OnOpenChange: onChange, Warnings: warnings}
		if p.Menu != nil {
			wire.KeepMenuOpen = p.Menu.Multiple && p.Menu.Selectable.Or(false)
		}
		encoded, err := protocol.Marshal("DropdownConfig", wire)
		if err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(p.TriggerAttrs)
		if err != nil {
			return err
		}
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		attrs["id"] = triggerID
		attrs["data-antgo-dropdown-trigger"] = id
		attrs["data-antgo-reset"] = "false"
		attrs["data-antgo-dropdown-trigger-baseclass"] = templ.Classes(prefix+"-trigger", templ.KV(prefix+"-rtl", settings.Direction == config.RTL), p.TriggerClass).String()
		attrs["class"] = templ.Classes(prefix+"-trigger", templ.KV(prefix+"-rtl", settings.Direction == config.RTL), p.TriggerClass, templ.KV(wire.OpenClass, open)).String()
		if disabled, ok := p.ChildDisabled.Get(); ok {
			attrs["disabled"] = disabled
		} else if disabled, ok := p.Disabled.Get(); ok {
			attrs["disabled"] = disabled
		}
		body := contents.Render(child, nil)
		trigger := element.HTML("span")(attrs, body)
		if p.RenderTrigger != nil {
			trigger = p.RenderTrigger(attrs, body)
			if trigger == nil {
				return fmt.Errorf("dropdown: nil trigger renderer")
			}
			trigger = render.ForwardIdentity(triggerID, trigger)
		}
		var source bytes.Buffer
		popup := content.Node{}
		selectable := false
		frame := menucontext.Frame{PrefixCls: prefix + "-menu", RootClass: templ.Classes(settings.CSSVar.Key, prefix+"-css-var").String(), Mode: "vertical", Selectable: &selectable, ClickOwner: id, SuppressStructuralStyle: true, ClassNames: menuSlots.Classes, OrderedStyles: menuSlots.Styles, ActiveKey: p.MenuActiveKey, ExpandIcon: menu.Icon(element.HTML("span"), menu.IconProps{Class: prefix + "-menu-submenu-arrow", Content: content.View(submenuIcon(prefix, settings.Direction == config.RTL))})}
		if declaredMenu != nil {
			used := false
			popup = content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
				if used {
					return fmt.Errorf("dropdown: PopupRender origin may render only once")
				}
				used = true
				return declaredMenu.Render(ctx, w)
			}))
		}
		renderer := p.PopupRender
		if renderer == nil {
			renderer = p.DropdownRender
		}
		if renderer != nil {
			popup = renderer(popup)
		}
		if err = popup.Validate(); err != nil {
			return err
		}
		err = func() error {
			defer scope.DeferStyles()()
			popupContext := menucontext.With(compact.With(ctx, nil), frame)
			if popup.Kind() == "text" {
				return element.HTML("span")(nil, contents.Render(popup, nil)).Render(popupContext, &source)
			}
			return contents.Render(popup, nil).Render(popupContext, &source)
		}()
		if err != nil {
			return err
		}
		scope.Require("dropdown")
		return template(view{ID: id, Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, StateKey: render.StateKey(stable, p.Key), Config: string(encoded), Consumer: consumer, Trigger: trigger, Popup: templ.Raw(source.String())}).Render(ctx, w)
	})
}

func resolveOpen(ctx context.Context, p Props) (bool, bool, *protocol.ValueBinding, *protocol.Codec, error) {
	if !p.Bind.IsSet() {
		return p.Open.Or(false), p.Open.IsSet(), nil, nil, nil
	}
	raw, initial, err := p.Bind.Source(ctx)
	if err != nil {
		return false, false, nil, nil, err
	}
	binding, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
	if err != nil {
		return false, false, nil, nil, err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return false, false, nil, nil, err
	}
	model, err := scope.Model(binding.Model)
	if err != nil {
		return false, false, nil, nil, err
	}
	data, err := codec.Data(model.Codec, model.Initial)
	if err != nil {
		return false, false, nil, nil, err
	}
	path := make([]any, len(binding.Path))
	for i, part := range binding.Path {
		if err = json.Unmarshal(part, &path[i]); err != nil {
			return false, false, nil, nil, err
		}
	}
	shape, _, present, err := codec.At(model.Codec, data, path)
	if err != nil {
		return false, false, nil, nil, err
	}
	if shape.Kind != "boolean" {
		return false, false, nil, nil, fmt.Errorf("dropdown: Bind requires a boolean source")
	}
	return initial, present, &binding, &shape, nil
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("dropdown-static")
		return nil
	})
}
