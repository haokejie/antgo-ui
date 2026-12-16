package popconfirm

import (
	"context"
	"github.com/haokejie/antgo-ui/components/popover"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"

	"github.com/a-h/templ"
)

var parts = []string{"root", "container", "arrow", "title", "content", "icon"}
var popoverParts = []string{"root", "container", "arrow", "title", "content"}

// Popover 的 content 包裹层与 Popconfirm 描述是两个真实位置，使用独立私有部位。
var aliases = map[string]string{"title": "confirmTitle", "content": "confirmContent", "icon": "confirmIcon"}

func semantics(ctx context.Context, p Props, defaults *config.PopconfirmConfig, outer *config.PopoverConfig, bottom *config.TooltipConfig) ([]protocol.SemanticState, error) {
	states := []protocol.SemanticState{}
	for _, open := range []bool{false, true} {
		raw := clone(p)
		if p.Bind.IsSet() {
			raw.Open = option.Some(open)
		}
		provider, local := semantic.Slots{}, semantic.Slots{}
		if defaults.Resolve.IsSet() {
			v, err := semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: raw})
			if err != nil {
				return nil, err
			}
			provider = v
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: clone(raw)}))
		}
		for _, slots := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
			if err := semanticstyles.ValidateSlots(slots, parts...); err != nil {
				return nil, err
			}
		}
		outerResolved := semantic.Slots{}
		if outer.Resolve.IsSet() {
			overlayStyle := p.OverlayStyle
			if overlayStyle == nil {
				overlayStyle = semantic.Style{}
			}
			outerProps := popover.Props{Title: content.Node{}, Content: content.View(templ.NopComponent), Open: option.Some(open), DefaultOpen: p.DefaultOpen, Bind: p.Bind, Placement: p.Placement, Trigger: p.Trigger, MouseEnterDelay: p.MouseEnterDelay, MouseLeaveDelay: p.MouseLeaveDelay, OverlayStyle: overlayStyle}
			v, err := semanticstyles.Registry(ctx).Resolve(outer.Resolve, semantic.Info{Props: outerProps})
			if err != nil {
				return nil, err
			}
			outerResolved = v
		}
		for _, slots := range []semantic.Slots{{ClassNames: outer.ClassNames, Styles: outer.Styles}, outerResolved} {
			if err := semanticstyles.ValidateSlots(slots, popoverParts...); err != nil {
				return nil, err
			}
		}
		bottomResolved := semantic.Slots{}
		if bottom.Resolve.IsSet() {
			bottomProps := tooltip.Props{Overlay: content.View(templ.NopComponent), Open: option.Some(open), DefaultOpen: p.DefaultOpen, Bind: p.Bind, Placement: p.Placement, Trigger: p.Trigger, MouseEnterDelay: p.MouseEnterDelay, MouseLeaveDelay: p.MouseLeaveDelay, OverlayStyle: p.OverlayStyle}
			v, err := semanticstyles.Registry(ctx).Resolve(bottom.Resolve, semantic.Info{Props: bottomProps})
			if err != nil {
				return nil, err
			}
			bottomResolved = v
		}
		for _, slots := range []semantic.Slots{{ClassNames: bottom.ClassNames, Styles: bottom.Styles}, bottomResolved} {
			if err := semanticstyles.ValidateSlots(slots, "root", "container", "arrow"); err != nil {
				return nil, err
			}
		}
		classes := semanticstyles.MergeClasses(bottom.ClassNames, bottomResolved.ClassNames, outer.ClassNames, outerResolved.ClassNames)
		confirmClasses := semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames)
		for part, name := range confirmClasses {
			mapped := part
			if alias, exists := aliases[part]; exists {
				mapped = alias
			}
			classes = semanticstyles.MergeClasses(classes, semantic.ClassNames{mapped: name})
		}
		styles := []protocol.SemanticStyle{}
		for _, part := range popoverParts {
			style := semanticstyles.OrderedStyle(part, bottom.Styles[part], bottomResolved.Styles[part])
			if part == "root" {
				style = semanticstyles.MergeOrderedStyles(part, style, semanticstyles.OrderedStyle(part, bottom.Style))
			}
			style = semanticstyles.MergeOrderedStyles(part, style, semanticstyles.OrderedStyle(part, outer.Styles[part], outerResolved.Styles[part]))
			if part == "root" {
				style = semanticstyles.MergeOrderedStyles(part, style, semanticstyles.OrderedStyle(part, outer.Style, defaults.Styles[part], provider.Styles[part], defaults.Style, p.Styles[part], local.Styles[part], p.OverlayStyle))
			} else if part == "container" || part == "arrow" {
				style = semanticstyles.MergeOrderedStyles(part, style, semanticstyles.OrderedStyle(part, defaults.Styles[part], provider.Styles[part], p.Styles[part], local.Styles[part]))
			}
			styles = append(styles, style)
		}
		for _, part := range []string{"title", "content", "icon"} {
			styles = append(styles, semanticstyles.OrderedStyle(aliases[part], defaults.Styles[part], provider.Styles[part], p.Styles[part], local.Styles[part]))
		}
		key := "closed"
		if open {
			key = "open"
		}
		states = append(states, protocol.SemanticState{Key: key, ClassNames: classes, Styles: styles})
	}
	return states, nil
}
