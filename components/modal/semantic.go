package modal

import (
	"context"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"strconv"
)

var publicParts = []string{"root", "header", "body", "footer", "container", "title", "wrapper", "mask", "close"}
var parts = append(append([]string{}, publicParts...), "panel")

func semantics(ctx context.Context, p Props, defaults *config.ModalConfig, mask, maskClosable bool) ([]protocol.SemanticState, error) {
	states := []protocol.SemanticState{}
	for _, open := range []bool{false, true} {
		raw := clone(p)
		if p.Bind.IsSet() {
			raw.Open = option.Some(open)
		}
		if raw.Width == nil {
			raw.Width = 520
		}
		raw.Mask = mask
		raw.MaskClosable = option.Some(maskClosable)
		provider, local := semantic.Slots{}, semantic.Slots{}
		if defaults.Resolve.IsSet() {
			v, err := semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: clone(raw)})
			if err != nil {
				return nil, err
			}
			provider = v
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: clone(raw)}))
		}
		base := semantic.Slots{ClassNames: defaults.ClassNames, Styles: defaults.Styles}
		own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
		for _, v := range []semantic.Slots{base, provider, own, local} {
			if err := semanticstyles.ValidateSlots(v, publicParts...); err != nil {
				return nil, err
			}
		}
		styles := []protocol.SemanticStyle{}
		for _, part := range publicParts {
			ordered := []semantic.Style{base.Styles[part], provider.Styles[part]}
			if part == "mask" {
				ordered = append([]semantic.Style{p.MaskStyle}, ordered...)
			}
			if part == "body" {
				ordered = append([]semantic.Style{p.BodyStyle}, ordered...)
			}
			if part == "wrapper" {
				ordered = append([]semantic.Style{p.WrapStyle}, ordered...)
			}
			ordered = append(ordered, own.Styles[part], local.Styles[part])
			if part == "root" {
				ordered = append(ordered, p.RootStyle)
			}
			styles = append(styles, semanticstyles.OrderedStyle(part, ordered...))
		}
		styles = append(styles, semanticstyles.OrderedStyle("panel", defaults.Style, p.Style))
		states = append(states, protocol.SemanticState{Key: strconv.FormatBool(open), ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, own.ClassNames, local.ClassNames), Styles: styles})
	}
	return states, nil
}
