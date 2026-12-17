package message

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/messagestyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"io"
)

type view struct {
	ID, Prefix, Theme, CSSVar, Config, StateKey, Layout string
	Sources                                             templ.Component
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, e := render.FromContext(ctx)
		if e == nil {
			scope.Require("message-static")
		}
		return e
	})
}

// NewGlobalHolder registers the root service for commands sent by later HTTP responses.
func NewGlobalHolder() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error { return registerGlobal(ctx) })
}

// NewHolder declares an empty contextual service. Notices mount only after open.
func NewHolder(props HolderProps) templ.Component {
	frozen := cloneHolder(props)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneHolder(frozen)
		ctx, _ = render.Children(ctx, nil)
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		defaults := settings.Message
		if defaults == nil {
			defaults = &config.MessageConfig{}
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		stable := p.ID
		if p.Ref.ID() != "" {
			if stable != "" && stable != p.Ref.ID() {
				return fmt.Errorf("message: ID and Ref disagree")
			}
			stable = p.Ref.ID()
		}
		id, e := scope.InstanceID(ctx, stable, "message", p.Key)
		if e != nil {
			return e
		}
		prefix, e := config.Prefix(ctx, "message", p.PrefixCls)
		if e != nil {
			return e
		}
		theme, e := render.ThemeID(ctx)
		if e != nil {
			return e
		}
		_, layout, e := render.RegionContext(ctx)
		if e != nil {
			return e
		}
		resolved, e := config.Current(ctx)
		if e != nil {
			return e
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		zero := resolved.Effective.ZeroRuntime.Or(false)
		if _, e = configuration.TokenConsumer(ctx, "Message"); e != nil {
			return e
		}
		if !zero && render.FragmentID(ctx) == "" && !scope.StylesDeferred() {
			if e = scope.RegisterSharedStyle(messagestyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), messagestyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); e != nil {
				return e
			}
		}
		d, e := duration(p.Duration, true)
		if e != nil {
			return e
		}
		enabled, threshold, e := stack(p.Stack)
		if e != nil {
			return e
		}
		top, e := offset(p.Top)
		if e != nil {
			return e
		}
		input := map[string]any{"duration": d, "stack": enabled, "top": top, "prefixCls": prefix, "rtl": p.RTL.Or(settings.Direction == config.RTL)}
		if threshold != nil {
			input["threshold"] = *threshold
		}
		var normalized struct {
			Duration  protocol.ComputedValue
			Stack     bool
			Threshold float64
		}
		if e = run(ctx, "prepare", input, &normalized); e != nil {
			return e
		}
		container, e := target(p.GetContainer, settings.PopupContainer)
		if e != nil {
			return e
		}
		semantic, e := holderSemantic(ctx, p, defaults)
		if e != nil {
			return e
		}
		if p.PauseOnHover.IsNull() || p.RTL.IsNull() {
			return fmt.Errorf("message: boolean options cannot be null")
		}
		defaultArgs := Args{Class: defaults.Class}
		defaultsWire, _, e := prepareArgs(ctx, defaultArgs, p, defaults, true)
		if e != nil {
			return e
		}
		glyphs := []templ.Component{}
		for _, entry := range []struct{ name, icon string }{{"success", "check-circle"}, {"info", "info-circle"}, {"warning", "exclamation-circle"}, {"error", "close-circle"}, {"loading", "loading"}} {
			glyphs = append(glyphs, roleTemplate(entry.name, icons.Builtin(entry.icon, nil)))
		}
		sources := []templ.Component{sourceTemplate("defaults", render.Group(glyphs...))}
		items := []map[string]any{}
		seen := map[string]bool{}
		for _, item := range p.Sources {
			canonical := item.Key.Canonical()
			if !item.Key.IsSet() || seen[canonical] {
				return fmt.Errorf("message: Sources need unique stable keys")
			}
			seen[canonical] = true
			wire, node, err := prepareSource(ctx, id, item, p, defaults)
			if err != nil {
				return err
			}
			items = append(items, wire)
			sources = append(sources, node)
		}
		wire := map[string]any{"rootPrefix": settings.PrefixCls, "iconPrefix": settings.IconPrefixCls, "hashClass": hash, "zeroRuntime": zero, "top": top, "duration": normalized.Duration, "pauseOnHover": p.PauseOnHover.Or(true), "rtl": p.RTL.Or(settings.Direction == config.RTL), "stack": normalized.Stack, "threshold": normalized.Threshold, "defaults": defaultsWire, "sources": items, "semantics": semantic}
		if p.TransitionName.IsNull() {
			return fmt.Errorf("message: TransitionName cannot be null")
		}
		if transition, ok := p.TransitionName.Get(); ok {
			wire["transitionName"] = transition
		}
		if container != "" {
			wire["container"] = container
		}
		if settings.PopupContainer != "" {
			wire["containerFallback"] = settings.PopupContainer
		}
		if n, err := optionalNumber(p.MaxCount, "maxCount"); err != nil {
			return err
		} else if n != nil {
			wire["maxCount"] = *n
		}
		if p.renderer != nil {
			r, err := p.renderer.wire(ctx)
			if err != nil {
				return err
			}
			wire["renderer"] = r
		}
		if err := control.StackBindings(ctx, wire, p.Stack, p.BindStack, p.BindThreshold); err != nil {
			return err
		}
		payload, e := protocol.Marshal("MessageConfig", wire)
		if e != nil {
			return e
		}
		scope.Require("message")
		done := scope.DeferStyles()
		defer done()
		return holderTemplate(view{ID: id, Prefix: prefix, Theme: theme, CSSVar: settings.CSSVar.Key, Config: string(payload), StateKey: render.StateKey(stable, p.Key), Layout: layout, Sources: render.Group(sources...)}).Render(ctx, w)
	})
}
