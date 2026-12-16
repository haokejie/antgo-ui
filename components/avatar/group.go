package avatar

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/avatarcontext"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/avatarstyles"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"io"
	"math"
	"strconv"
	"strings"
)

type Max struct {
	Count   option.Value[float64]
	Style   semantic.Style
	Popover *popover.Props
}
type GroupProps struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Style                           semantic.Style
	Size                            any
	Shape                           Shape
	Max                             *Max
	// Deprecated fields preserve presence separately from false/zero/null.
	MaxCount            option.Value[float64]
	MaxStyle            semantic.Style
	MaxPopoverPlacement option.Value[popover.Placement]
	MaxPopoverTrigger   option.Value[string]
}

func Group(p GroupProps, children ...templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		slot := templ.GetChildren(ctx)
		ctx = templ.ClearChildren(ctx)
		if p.Shape != "" && p.Shape != Circle && p.Shape != Square {
			return fmt.Errorf("avatar: invalid Group shape")
		}
		local, e := avatarcontext.Size(p.Size)
		if e != nil {
			return e
		}
		settings, e := config.CurrentConfig(ctx)
		if e != nil {
			return e
		}
		scope, e := render.FromContext(ctx)
		if e != nil {
			return e
		}
		id, e := identity(ctx, p.ID, p.Ref, p.Key)
		if e != nil {
			return e
		}
		prefix, e := config.Prefix(ctx, "avatar", p.PrefixCls)
		if e != nil {
			return e
		}
		themeID, e := render.ThemeID(ctx)
		if e != nil {
			return e
		}
		parent := avatarcontext.Current(ctx)
		group := &protocol.AvatarContext{Owner: id, Size: local, Shape: string(p.Shape)}
		if !avatarcontext.TruthySize(local) {
			group.Size = nil
			if parent != nil {
				group.Size = parent.Size
			}
		}
		if parent != nil {
			if group.Shape == "" {
				group.Shape = parent.Shape
			}
		}
		ctx = avatarcontext.With(ctx, group)
		items, e := collect(ctx, children, slot)
		if e != nil {
			return e
		}
		strict := settings.Warning == nil || settings.Warning.Strict.Or(true)
		warnings := []protocol.DevWarning{}
		for _, v := range []struct {
			present   bool
			old, next string
		}{{p.MaxCount.IsSet(), "maxCount", "max={{ count: number }}"}, {p.MaxStyle != nil, "maxStyle", "max={{ style: CSSProperties }}"}, {p.MaxPopoverPlacement.IsSet(), "maxPopoverPlacement", "max={{ popover: PopoverProps }}"}, {p.MaxPopoverTrigger.IsSet(), "maxPopoverTrigger", "max={{ popover: PopoverProps }}"}} {
			if v.present {
				warnings = append(warnings, devwarning.Add(ctx, "Avatar.Group", "deprecated", "`"+v.old+"` is deprecated. Please use `"+v.next+"` instead.", strict)...)
			}
		}
		count := p.MaxCount.Or(0)
		if p.Max != nil && p.Max.Count.Or(0) != 0 {
			count = p.Max.Count.Or(0)
		}
		if !avatarcontext.Safe(count) {
			return fmt.Errorf("avatar: max count must be finite and safe")
		}
		body := []templ.Component{}
		cut := len(items)
		if count != 0 && count < float64(len(items)) {
			cut = int(math.Trunc(count))
			if cut < 0 {
				cut = len(items) + cut
			}
			if cut < 0 {
				cut = 0
			}
			if cut > len(items) {
				cut = len(items)
			}
		}
		for _, n := range items[:cut] {
			body = append(body, n)
		}
		if count != 0 && count < float64(len(items)) {
			hidden := []templ.Component{}
			for _, n := range items[cut:] {
				hidden = append(hidden, n)
			}
			pop := popover.Props{DestroyOnHidden: option.Some(true)}
			style := p.MaxStyle
			if p.Max != nil {
				if p.Max.Style != nil {
					style = p.Max.Style
				}
				if p.Max.Popover != nil {
					pop = *p.Max.Popover
					if !pop.DestroyOnHidden.IsSet() {
						pop.DestroyOnHidden = option.Some(true)
					}
				}
			}
			if !pop.Content.IsSet() && pop.RenderContent == nil && !pop.BindContent.IsSet() {
				pop.Content = content.View(render.Group(hidden...))
			}
			if pop.Trigger == nil {
				if t := p.MaxPopoverTrigger.Or(""); t != "" {
					pop.Trigger = []string{t}
				} else {
					pop.Trigger = []string{"hover"}
				}
			}
			if pop.Placement == "" {
				pop.Placement = p.MaxPopoverPlacement.Or(popover.Top)
				if pop.Placement == "" {
					pop.Placement = popover.Top
				}
			}
			pop.RootClass = strings.TrimSpace(prefix + "-group-popover " + pop.RootClass)
			overflow := Props{Body: content.Text("+" + strconv.FormatFloat(float64(len(items))-count, 'f', -1, 64)), Style: style}
			// Keep the native Avatar's invariant/caller classes in the popup's
			// existing open-class authority, including class-name collisions.
			childPrefix, e := config.Prefix(ctx, "avatar", "")
			if e != nil {
				return e
			}
			childSize, childShape, e := appearance(overflow, settings, group)
			if e != nil {
				return e
			}
			caller := avatarClasses(childPrefix, protocol.AvatarConfig{BaseClass: baseClasses(childPrefix, childShape, settings.Avatar, overflow), Size: childSize})
			pop.TriggerClass = mergeForwarded(pop.TriggerClass, caller)
			pop.RenderTrigger = func(attrs templ.Attributes, _ templ.Component) templ.Component {
				return avatarNode{props: overflow, forwarded: attrs}
			}
			body = append(body, popover.New(pop))
		}
		base := strings.TrimSpace(strings.Join([]string{prefix + "-group", p.Class, p.RootClass}, " "))
		if settings.Direction == config.RTL {
			base += " " + prefix + "-group-rtl"
		}
		wire := protocol.AvatarConfig{Kind: "group", RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, BaseClass: base, Shape: string(p.Shape), SrcKind: "absent", SrcIdentity: "group", Events: []protocol.DOMListener{}, Styles: []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", p.Style)}, Context: group, Warnings: warnings}
		css, e := semanticstyles.OwnedCSS(id, []protocol.SemanticState{{Key: "static", ClassNames: map[string]string{}, Styles: wire.Styles}})
		if e != nil {
			return e
		}
		if e = scope.RegisterStyle(semanticstyles.ID(id)+"-motion-avatar", id+":motion:avatar", css); e != nil {
			return e
		}
		hash, e := avatarstyles.Sheet.Prepare(ctx, prefix)
		if e != nil {
			return e
		}
		encoded, e := protocol.Marshal("AvatarConfig", wire)
		if e != nil {
			return e
		}
		scope.Require("avatar")
		return groupTemplate(view{Hash: hash, ID: id, StateKey: render.StateKey(stableID(p.ID, p.Ref), p.Key), Prefix: prefix, Theme: themeID, CSSVar: settings.CSSVar.Key, Class: base, Config: string(encoded), Kind: "group", Body: render.Group(body...)}).Render(ctx, w)
	})
}
