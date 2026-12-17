package timeline

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/steps"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/timelinestyles"
	"github.com/haokejie/antgo-ui/internal/stepscontext"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"slices"
)

func warningDescriptors(ctx context.Context, p Props, legacy bool, strict bool) []protocol.DevWarning {
	result := []protocol.DevWarning{}
	deprecated := func(old, next, extra string) {
		message := "`" + old + "` is deprecated. Please use `" + next + "` instead."
		if extra != "" {
			message += " " + extra
		}
		result = append(result, devwarning.Add(ctx, "Timeline", "deprecated", message, strict)...)
	}
	if legacy {
		deprecated("Timeline.Item", "items", "")
	}
	if p.Pending.Truthy() {
		deprecated("pending", "items", "You can create a `item` as pending node directly.")
	}
	if p.PendingDot.Truthy() {
		deprecated("pendingDot", "items", "You can create a `item` as pending node directly.")
	}
	if p.Mode == Left || p.Mode == Right {
		deprecated("mode=left|right", "mode=start|end", "")
	}
	for _, pair := range []struct {
		old, next string
		present   func(Item) bool
	}{
		{"label", "title", func(item Item) bool { return item.Label.Truthy() }},
		{"children", "content", func(item Item) bool { return item.Children.Truthy() }},
		{"dot", "icon", func(item Item) bool { return item.Dot.Truthy() }},
		{"position", "placement", func(item Item) bool { return item.Position != "" }},
	} {
		for _, item := range p.Items {
			if pair.present(item) {
				deprecated("items."+pair.old, "items."+pair.next, "")
				break
			}
		}
	}
	return result
}

func New(props Props, children ...templ.Component) templ.Component {
	frozen, explicit := cloneProps(props), slices.Clone(children)
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		p := cloneProps(frozen)
		slot := templ.GetChildren(ctx)
		ctx = templ.ClearChildren(ctx)
		if err := validateProps(p); err != nil {
			return err
		}
		var err error
		p.Attrs, err = render.NativeAttributes(p.Attrs)
		if err != nil {
			return err
		}
		legacy := present(slot)
		for _, child := range explicit {
			legacy = legacy || present(child)
		}
		items := p.Items
		if items == nil {
			items, err = collect(ctx, explicit, slot)
			if err != nil {
				return err
			}
		}
		if err = validateItems(items); err != nil {
			return err
		}
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		defaults := settings.Timeline
		if defaults == nil {
			defaults = &semantic.Config{}
		}
		prefix, err := config.Prefix(ctx, "timeline", p.PrefixCls)
		if err != nil {
			return err
		}
		if p.Ref.ID() != "" {
			if p.ID != "" && p.ID != p.Ref.ID() {
				return fmt.Errorf("timeline: ID and Ref disagree")
			}
			p.ID = p.Ref.ID()
		}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		warnings := warningDescriptors(ctx, p, legacy, strict)
		p.Mode = normalizedMode(p.Mode)
		if p.Orientation == "" {
			p.Orientation = Vertical
		}
		if p.Variant == "" {
			value, _ := variantcontext.Supported(ctx, string(settings.TimelineVariant), settings.Variant, "outlined", "filled")
			p.Variant = config.Variant(value)
		}
		p.Items = convertItems(items, p, prefix, settings.PrefixCls)
		classes, styles, err := semanticPlans(ctx, p, defaults, prefix)
		if err != nil {
			return err
		}
		ordinary, err := titleStyle(p, settings.PrefixCls)
		if err != nil {
			return err
		}
		alternate := p.Mode == Alternate
		if p.Orientation == Vertical {
			for _, item := range p.Items {
				alternate = alternate || item.Title.Truthy()
			}
		}
		class := templ.Classes(prefix, defaults.Class, p.Class, templ.KV(prefix+"-horizontal", p.Orientation == Horizontal), templ.KV(prefix+"-layout-alternate", alternate), templ.KV(prefix+"-rtl", settings.Direction == config.RTL)).String()
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		resolved, err := config.Current(ctx)
		if err != nil {
			return err
		}
		hash := themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
		scope.Require("timeline")
		frame := &stepscontext.Frame{RootTag: "ol", ItemTag: "li", Component: "timeline", ComponentPrefix: prefix, SuppressProviderSemantic: true, RailFollowPrevStatus: p.Reverse, Warnings: warnings, OrderedStyles: styles}
		inner := steps.Props{ID: p.ID, Ref: steps.NewRef(p.Ref.ID()), Key: p.Key, Class: class, RootClass: p.RootClass, Attrs: p.Attrs, Events: p.Events, Items: stepItems(p.Items), Current: option.Some(float64(len(p.Items) - 1)), Type: steps.Dot, Orientation: p.Orientation, Variant: p.Variant, ClassNames: classes, Style: ordinary}
		if err = steps.New(inner).Render(stepscontext.With(ctx, frame), w); err != nil {
			return err
		}
		// Native insertion effects publish the child Steps styles before Timeline.
		if !resolved.Effective.ZeroRuntime.Or(false) && render.FragmentID(ctx) == "" {
			return scope.RegisterSharedStyle(timelinestyles.ID(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls), timelinestyles.CSS(prefix, hash, settings.CSSVar.Prefix, settings.PrefixCls))
		}
		return nil
	})
}

func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("steps-static")
		scope.Require("timeline-static")
		return nil
	})
}
