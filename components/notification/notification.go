package notification

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/notificationstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"io"
)

type view struct {
	ID, Prefix, Theme, CSSVar, Config, StateKey, Layout string
	Sources                                             templ.Component
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err == nil {
			scope.Require("notification-static")
		}
		return err
	})
}

// NewGlobalHolder 显式登记 App 根通知出口，供初页没有静态通知动作、后续 HTTP 才发送通知时使用。
func NewGlobalHolder() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error { return registerGlobal(ctx) })
}

// NewHolder 声明空的 contextHolder；通知只在收到命令后进入实际容器。
func NewHolder(props HolderProps) templ.Component {
	frozen := cloneHolder(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneHolder(frozen)
		ctx, _ = render.Children(ctx, nil)
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Notification
		if defaults == nil {
			defaults = &config.NotificationConfig{}
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		stable := p.ID
		if p.Ref.ID() != "" {
			if stable != "" && stable != p.Ref.ID() {
				return fmt.Errorf("notification: ID and Ref disagree")
			}
			stable = p.Ref.ID()
		}
		id, err := scope.InstanceID(ctx, stable, "notification", p.Key)
		if err != nil {
			return err
		}
		prefix, err := config.Prefix(ctx, "notification", p.PrefixCls)
		if err != nil {
			return err
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		_, layout, err := render.RegionContext(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		if _, err = configuration.TokenConsumer(ctx, "Notification"); err != nil {
			return err
		}
		if !zero && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if err = scope.RegisterSharedStyle(notificationstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), notificationstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); err != nil {
				return err
			}
		}
		place, err := placement(p.Placement)
		if err != nil {
			return err
		}
		d, err := duration(p.Duration, true)
		if err != nil {
			return err
		}
		stackEnabled, threshold, err := stack(p.Stack)
		if err != nil {
			return err
		}
		input := map[string]any{"duration": d, "stack": stackEnabled}
		if threshold != nil {
			input["threshold"] = threshold
		}
		var normalized struct {
			Duration  protocol.ComputedValue `json:"duration"`
			Stack     bool                   `json:"stack"`
			Threshold float64                `json:"threshold"`
		}
		if err = run(ctx, "prepare", input, &normalized); err != nil {
			return err
		}
		inherited := ""
		if settings.PopupContainer != "" {
			inherited = `[id="` + semanticstyles.Quote(settings.PopupContainer) + `"]`
		}
		container, err := target(p.GetContainer, "")
		if err != nil {
			return err
		}
		semantic, err := holderSemantic(ctx, p, defaults)
		if err != nil {
			return err
		}
		closeLabel, err := settings.Locale.Text("global", "close")
		if err != nil {
			return err
		}
		if p.ShowProgress.IsNull() || p.PauseOnHover.IsNull() || p.RTL.IsNull() {
			return fmt.Errorf("notification: boolean options cannot be null")
		}
		defaultArgs := Args{Class: templ.Classes(defaults.Class, p.Class).String()}
		defaultsWire, defaultRoles, err := prepareArgs(ctx, defaultArgs, p, defaults, true)
		if err != nil {
			return err
		}
		if defaultRoles["closeIcon"].IsNullish() && !defaultRoles["closeIcon"].IsSet() {
			defaultRoles["closeIcon"] = content.View(icons.Builtin("close", templ.Attributes{"class": prefix + "-notice-close-icon", "aria-label": closeLabel}))
		}
		sources := []templ.Component{}
		defaultNodes := []templ.Component{}
		for _, name := range []string{"closeIcon"} {
			if n := defaultRoles[name]; !n.IsNullish() {
				defaultNodes = append(defaultNodes, roleTemplate(name, renderRole(id, defaultArgs, name, n)))
			}
		}
		for _, name := range []string{"success", "info", "warning", "error"} {
			icon := map[string]string{"success": "check-circle", "info": "info-circle", "warning": "exclamation-circle", "error": "close-circle"}[name]
			defaultNodes = append(defaultNodes, roleTemplate(name, icons.Builtin(icon, nil)))
		}
		sources = append(sources, sourceTemplate("defaults", render.Group(defaultNodes...)))
		items := []map[string]any{}
		seen := map[string]bool{}
		for _, item := range p.Sources {
			canonical := item.Key.Canonical()
			if !item.Key.IsSet() || seen[canonical] {
				return fmt.Errorf("notification: Sources need unique stable keys")
			}
			seen[canonical] = true
			wire, node, e := prepareSource(ctx, id, item, p, defaults)
			if e != nil {
				return e
			}
			items = append(items, wire)
			sources = append(sources, node)
		}
		wire := map[string]any{"rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zero, "closeLabel": closeLabel, "placement": place, "duration": normalized.Duration, "showProgress": p.ShowProgress.Or(false), "pauseOnHover": p.PauseOnHover.Or(true), "rtl": p.RTL.Or(settings.Direction == config.RTL), "stack": normalized.Stack, "threshold": normalized.Threshold, "defaults": defaultsWire, "sources": items, "semantics": semantic}
		if container != "" {
			wire["container"] = container
		}
		if inherited != "" {
			wire["containerFallback"] = inherited
		}
		for name, v := range map[string]option.Value[float64]{"top": p.Top, "bottom": p.Bottom, "maxCount": p.MaxCount} {
			n, e := optionalNumber(v, name)
			if e != nil {
				return e
			}
			if n != nil {
				wire[name] = n
			}
		}
		if p.renderer != nil {
			r, e := p.renderer.wire(ctx)
			if e != nil {
				return e
			}
			wire["renderer"] = r
		}
		if err := control.StackBindings(ctx, wire, p.Stack, p.BindStack, p.BindThreshold); err != nil {
			return err
		}
		payload, err := protocol.Marshal("NotificationConfig", wire)
		if err != nil {
			return err
		}
		scope.Require("notification")
		done := scope.DeferStyles()
		defer done()
		return holderTemplate(view{ID: id, Prefix: prefix, Theme: theme, CSSVar: settings.CSSVar.Key, Config: string(payload), StateKey: render.StateKey(stable, p.Key), Layout: layout, Sources: render.Group(sources...)}).Render(ctx, w)
	})
}
