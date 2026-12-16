package breadcrumb

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/breadcrumbstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"io"
	"slices"
)

type view struct {
	Attrs templ.Attributes
	Items []templ.Component
}

func New(props Props, children ...templ.Component) templ.Component {
	frozen, freezeErr := snapshot(props)
	nodes := slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if freezeErr != nil {
			return freezeErr
		}
		p, err := snapshot(frozen)
		if err != nil {
			return err
		}
		slot := templ.GetChildren(ctx)
		ctx = templ.ClearChildren(ctx)
		if err = validate(p); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Breadcrumb
		if defaults == nil {
			defaults = &config.BreadcrumbConfig{}
		}
		if p.Separator.IsNullish() {
			p.Separator = defaults.Separator
		}
		if p.Separator.IsNullish() {
			p.Separator = content.Text("/")
		}
		// Native semantic props normalize separator, retaining the declared icon.
		state, err := semantics(ctx, p, &defaults.Config)
		if err != nil {
			return err
		}
		if p.DropdownIcon.IsNullish() {
			p.DropdownIcon = defaults.DropdownIcon
		}
		if p.DropdownIcon.IsNullish() {
			p.DropdownIcon = content.View(defaultIcon())
		}
		prefix, err := config.Prefix(ctx, "breadcrumb", p.PrefixCls)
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
				return fmt.Errorf("breadcrumb: ID and Ref disagree")
			}
			stable = p.Ref.ID()
		}
		id, err := scope.InstanceID(ctx, stable, "breadcrumb", p.Key)
		if err != nil {
			return err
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
			if err = scope.RegisterSharedStyle(breadcrumbstyles.IDWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls), breadcrumbstyles.CSSWithIcon(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls, settings.IconPrefixCls)); err != nil {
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
		rows := p.Items
		legacy := false
		if rows == nil && p.Routes != nil {
			rows = legacyRoutes(p.Routes)
		}
		if len(rows) == 0 {
			rows, err = collect(ctx, nodes, slot)
			if err != nil {
				return err
			}
			legacy = true
		}
		eval, err := newEvaluator(ctx, p)
		if err != nil {
			return err
		}
		defer eval.cancel()
		builder := builder{ctx: ctx, id: id, prefix: prefix, separatorPrefix: settings.PrefixCls + "-breadcrumb", semantics: state, props: p, eval: eval, legacy: legacy, targets: []protocol.BreadcrumbTarget{}}
		original := p.Items
		if original == nil {
			original = p.Routes
		}
		body, err := builder.rows(rows, original)
		if err != nil {
			return err
		}
		events, err := control.DOMEvents(ctx, p.Events)
		if err != nil {
			return err
		}
		warnings := []protocol.DevWarning{}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		if p.Routes != nil {
			warnings = append(warnings, devwarning.Add(ctx, "Breadcrumb", "deprecated", "`routes` is deprecated. Please use `items` instead.", strict)...)
		}
		if legacy && len(rows) > 0 {
			warnings = append(warnings, devwarning.Add(ctx, "Breadcrumb", "deprecated", "`Breadcrumb.Item and Breadcrumb.Separator` is deprecated. Please use `items` instead.", strict)...)
		}
		wire := protocol.BreadcrumbConfig{RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, HashClass: hash, ZeroRuntime: zero, Rtl: settings.Direction == config.RTL, Semantics: []protocol.SemanticState{state}, Events: events, Targets: builder.targets, Warnings: warnings}
		encoded, err := protocol.Marshal("BreadcrumbConfig", wire)
		if err != nil {
			return err
		}
		attrs, err := render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		if attrs == nil {
			attrs = templ.Attributes{}
		}
		attrs["id"] = id
		attrs["class"] = templ.Classes(prefix, hash, settings.CSSVar.Key, defaults.Class, p.Class, p.RootClass, state.ClassNames["root"], templ.KV(prefix+"-rtl", settings.Direction == config.RTL)).String()
		attrs["data-antgo-component"] = "breadcrumb"
		attrs["data-antgo-prefix"] = prefix
		attrs["data-antgo-theme"] = themeID
		attrs["data-antgo-css-var"] = settings.CSSVar.Key
		attrs["data-antgo-css-var-user"] = templ.Classes(prefix, defaults.Class, p.Class, p.RootClass, state.ClassNames["root"], templ.KV(prefix+"-rtl", settings.Direction == config.RTL)).String()
		attrs["data-antgo-css-var-caller"] = templ.Classes(p.Class, p.RootClass).String()
		attrs["data-antgo-state-key"] = render.StateKey(p.ID, p.Key)
		attrs["data-antgo-props"] = string(encoded)
		attrs["data-antgo-semantic-owner"] = id
		attrs["data-antgo-semantic-state"] = "static"
		attrs["data-antgo-reset"] = "false"
		scope.Require("breadcrumb")
		return template(view{Attrs: attrs, Items: body}).Render(ctx, w)
	})
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		s, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		s.Require("breadcrumb-static")
		return nil
	})
}
