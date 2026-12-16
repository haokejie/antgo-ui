package popconfirm

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/popupfamily"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/popconfirmstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"slices"
	"strings"

	"github.com/a-h/templ"
)

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("popconfirm-static")
		return nil
	})
}

func New(props Props, children ...templ.Component) templ.Component {
	frozen, nodes := clone(props), slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := clone(frozen)
		if p.Bind.IsSet() && p.Open.IsSet() {
			return fmt.Errorf("popconfirm: Bind and Open are exclusive")
		}
		if p.RenderTitle != nil && p.Title.IsSet() || p.RenderDescription != nil && p.Description.IsSet() {
			return fmt.Errorf("popconfirm: slot and render function are exclusive")
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Popconfirm
		if defaults == nil {
			defaults = &config.PopconfirmConfig{}
		}
		outer := settings.Popover
		if outer == nil {
			outer = &config.PopoverConfig{}
		}
		bottom := settings.Tooltip
		if bottom == nil {
			bottom = &config.TooltipConfig{}
		}
		prefix, err := config.Prefix(ctx, "popconfirm", p.PrefixCls)
		if err != nil {
			return err
		}
		if _, err = configuration.TokenConsumer(ctx, "Popconfirm"); err != nil {
			return err
		}
		if p.Placement == "" {
			p.Placement = Top
		}
		if p.OkType == "" {
			p.OkType = button.Primary
		}
		if p.Trigger == nil {
			p.Trigger = slices.Clone(defaults.Trigger)
		}
		if p.Trigger == nil {
			p.Trigger = []string{"click"}
		}
		p.MouseEnterDelay = option.Some(p.MouseEnterDelay.Or(defaults.MouseEnterDelay.Or(.1)))
		p.MouseLeaveDelay = option.Some(p.MouseLeaveDelay.Or(defaults.MouseLeaveDelay.Or(.1)))
		states, err := semantics(ctx, p, defaults, outer, bottom)
		if err != nil {
			return err
		}
		if err = semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"root": p.Style}}, "root"); err != nil {
			return err
		}
		title, description, icon := p.Title, p.Description, p.Icon
		if p.RenderTitle != nil {
			title = p.RenderTitle()
		}
		if p.RenderDescription != nil {
			description = p.RenderDescription()
		}
		if !icon.IsSet() {
			icon = content.View(icons.Builtin("exclamation-circle", nil))
		}
		for _, n := range []content.Node{title, description, icon, p.OkText, p.CancelText} {
			if err = n.Validate(); err != nil {
				return err
			}
		}
		okText, cancelText := p.OkText, p.CancelText
		if !okText.Truthy() {
			text, e := settings.Locale.Text("Popconfirm", "okText")
			if e != nil {
				return e
			}
			okText = content.Text(text)
		}
		if !cancelText.Truthy() {
			text, e := settings.Locale.Text("Popconfirm", "cancelText")
			if e != nil {
				return e
			}
			cancelText = content.Text(text)
		}
		confirm, err := control.Event(ctx, p.OnConfirm)
		if err != nil {
			return err
		}
		cancel, err := control.Event(ctx, p.OnCancel)
		if err != nil {
			return err
		}
		popupClick, err := control.Event(ctx, p.OnPopupClick)
		if err != nil {
			return err
		}
		wire := &protocol.PopconfirmConfig{Prefix: prefix, Disabled: p.Disabled.Or(false), ConfirmOverride: p.OkButtonProps != nil && p.OkButtonProps.OnClick.IsSet(), CancelOverride: p.CancelButtonProps != nil && p.CancelButtonProps.OnClick.IsSet(), LoadingOverride: loadingOverride(p), OnConfirm: confirm, OnCancel: cancel, OnPopupClick: popupClick}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		if !resolved.Effective.ZeroRuntime.Or(false) && render.FragmentID(ctx) == "" {
			if err = scope.RegisterSharedStyle(popconfirmstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), popconfirmstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); err != nil {
				return err
			}
		}
		scope.Require("popconfirm")
		open := p.Open.Or(p.DefaultOpen.Or(false))
		if p.Open.IsNull() {
			open = false
		}
		if p.Bind.IsSet() {
			_, value, e := p.Bind.Source(ctx)
			if e != nil {
				return e
			}
			open = value
		}
		state := states[0]
		if open {
			state = states[1]
		}
		adapter := popupfamily.Popover{Semantics: states, Overlay: protocol.PopoverOverlay{ContentRenderable: true}, Popconfirm: wire, Render: func(_ context.Context, id, _ string) (templ.Component, error) {
			ok, err := confirmButton(p, id, okText)
			if err != nil {
				return nil, err
			}
			cancel := cancelButton(p, id, cancelText)
			return sources(id, bodyView{ID: id, Prefix: prefix, State: state, Title: title, Description: description, Icon: icon, Ok: ok, Cancel: cancel, ShowCancel: p.ShowCancel.Or(true)}), nil
		}}
		common := tooltip.Props{ID: p.ID, PrefixCls: "", RootClass: p.RootClass, Class: p.Class, OpenClass: p.OpenClass, TriggerID: p.TriggerID, ContentID: p.ContentID, Key: p.Key, Ref: p.Ref, RenderTrigger: p.RenderTrigger, TriggerAttrs: p.TriggerAttrs, TriggerClass: p.TriggerClass, TriggerStyle: p.TriggerStyle, Events: p.Events, Open: p.Open, DefaultOpen: p.DefaultOpen, Bind: p.Bind, Trigger: p.Trigger, Placement: p.Placement, Arrow: p.Arrow, PointAtCenter: p.PointAtCenter, AutoAdjustOverflow: p.AutoAdjustOverflow, Overflow: p.Overflow, Align: p.Align, BuiltinPlacements: p.BuiltinPlacements, MouseEnterDelay: p.MouseEnterDelay, MouseLeaveDelay: p.MouseLeaveDelay, DestroyOnHidden: p.DestroyOnHidden, DestroyTooltipOnHide: p.DestroyTooltipOnHide, Fresh: p.Fresh, ForceRender: p.ForceRender, PopupContainer: p.PopupContainer, TooltipContainer: p.TooltipContainer, ZIndex: p.ZIndex, MotionName: p.MotionName, Color: p.Color, Style: p.Style, OverlayInnerStyle: p.OverlayInnerStyle, OnOpenChange: p.OnOpenChange, AfterOpenChange: p.AfterOpenChange}
		// Popconfirm先合并自身arrow；未声明show时结果为true，不继承Popover的false。
		if !common.Arrow.IsSet() {
			common.Arrow = option.Some(defaults.Arrow.Or(true))
		}
		if !common.PointAtCenter.IsSet() {
			common.PointAtCenter = defaults.PointAtCenter
		}
		if !common.PointAtCenter.IsSet() {
			common.PointAtCenter = outer.PointAtCenter
		}
		if !common.PointAtCenter.IsSet() {
			common.PointAtCenter = bottom.PointAtCenter
		}
		common.OverlayClass = strings.TrimSpace(prefix + " " + defaults.Class + " " + outer.Class + " " + bottom.Class + " " + p.OverlayClass)
		return tooltip.New(common, nodes...).Render(popupfamily.WithPopover(ctx, adapter), w)
	})
}

type bodyView struct {
	ID, Prefix               string
	State                    protocol.SemanticState
	Title, Description, Icon content.Node
	Ok, Cancel               templ.Component
	ShowCancel               bool
}

func node(n content.Node) templ.Component { return contents.Render(n, nil) }
func class(v bodyView, base, part string) string {
	return strings.TrimSpace(base + " " + v.State.ClassNames[part])
}

func buttonFrame(p button.Props, id, action string, text content.Node, transientLoading bool) templ.Component {
	c := button.New(p, node(text))
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return c.Render(buttonfamily.With(ctx, buttonfamily.Frame{Component: "button", TransientLoading: transientLoading, Attributes: templ.Attributes{"data-antgo-popconfirm-action": action, "data-antgo-popconfirm-owner": id}}), w)
	})
}

func confirmButton(p Props, id string, text content.Node) (templ.Component, error) {
	props := button.Props{Size: button.Small, Type: p.OkType}
	if p.OkType == "danger" {
		props.Type = button.Default
		props.Danger = true
	}
	if p.OkButtonProps != nil {
		props = *cloneButton(p.OkButtonProps)
		if props.Size == "" {
			props.Size = button.Small
		}
		if props.Type == "" {
			props.Type = p.OkType
			if p.OkType == "danger" {
				props.Type = button.Default
				props.Danger = true
			}
		}
	}
	if p.OkButtonLoading != nil {
		props.Loading = *p.OkButtonLoading
	}
	if props.ID == "" {
		props.ID = id + "-ok"
	}
	return buttonFrame(props, id, "confirm", text, !loadingOverride(p)), nil
}

func cancelButton(p Props, id string, text content.Node) templ.Component {
	props := button.Props{Size: button.Small}
	if p.CancelButtonProps != nil {
		props = *cloneButton(p.CancelButtonProps)
		if props.Size == "" {
			props.Size = button.Small
		}
	}
	if props.ID == "" {
		props.ID = id + "-cancel"
	}
	return buttonFrame(props, id, "cancel", text, false)
}
