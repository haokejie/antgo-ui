package inputnumber

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/space"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/compact"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"io"
)

// 旧addon路径通过真正的Compact子上下文渲染核心，避免先算布局再套外壳。
func legacy[T any](ctx context.Context, p Props[T], w io.Writer) (bool, error) {
	if !p.AddonBefore.Truthy() && !p.AddonAfter.Truthy() {
		return false, nil
	}
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return true, err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return true, err
	}
	stable, err := control.FieldID(ctx, p.ID)
	if err != nil {
		return true, err
	}
	id, err := scope.InstanceID(ctx, stable, "inputnumber", p.Key)
	if err != nil {
		return true, err
	}
	prefix, err := config.Prefix(ctx, "input-number", p.PrefixCls)
	if err != nil {
		return true, err
	}
	resolved, err := config.Current(ctx)
	if err != nil {
		return true, err
	}
	hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
	core := clone(p)
	core.preparedID = id
	core.RootClass = ""
	core.AddonBefore = content.Node{}
	core.AddonAfter = content.Node{}
	core.legacyBefore = p.AddonBefore.IsSet()
	core.legacyAfter = p.AddonAfter.IsSet()
	items := []templ.Component{}
	status := p.Status
	if field := control.CurrentStatus(ctx); field != nil && status == "" && !p.HasStatus {
		status = field.Initial
	}
	addon := func(role string, node content.Node) templ.Component {
		return space.Addon(space.AddonProps{Class: templ.Classes(prefix+"-addon", hash, settings.CSSVar.Key).String(), Variant: string(p.Variant), Disabled: p.Disabled.Or(false), Status: status}, templ.ComponentFunc(func(c context.Context, w io.Writer) error {
			return renderNode(id+"-root", role, node).Render(control.WithoutStatus(control.WithoutField(compact.With(c, nil))), w)
		}))
	}
	if p.AddonBefore.Truthy() {
		items = append(items, addon("addonBefore", p.AddonBefore))
	}
	items = append(items, render.ForwardIdentity(id, New(core)))
	if p.AddonAfter.Truthy() {
		items = append(items, addon("addonAfter", p.AddonAfter))
	}
	return true, space.Compact(space.CompactProps{RootClass: p.RootClass}, items...).Render(ctx, w)
}
