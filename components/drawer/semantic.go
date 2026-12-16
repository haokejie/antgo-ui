package drawer

import (
	"context"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"strconv"
)

var parts = []string{"root", "mask", "header", "title", "extra", "section", "body", "footer", "wrapper", "dragger", "close", "content"}

func semantics(ctx context.Context, p Props, defaults *config.DrawerConfig, mask, maskClosable bool) ([]protocol.SemanticState, error) {
	states := []protocol.SemanticState{}
	for _, open := range []bool{false, true} {
		raw := clone(p)
		if p.Bind.IsSet() {
			raw.Open = option.Some(open)
		}
		if raw.DefaultSize == nil {
			raw.DefaultSize = 378
		}
		if raw.Push == nil {
			raw.Push = PushConfig{Distance: 180}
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
			if err := semanticstyles.ValidateSlots(v, parts...); err != nil {
				return nil, err
			}
		}
		styles := []protocol.SemanticStyle{}
		for _, part := range parts {
			var aliases []semantic.Style
			switch part {
			case "root":
				aliases = []semantic.Style{p.RootStyle}
			case "section":
				aliases = []semantic.Style{p.DrawerStyle, p.Style}
			case "mask":
				aliases = []semantic.Style{p.MaskStyle}
			case "wrapper":
				aliases = []semantic.Style{p.ContentWrapperStyle}
			case "header":
				aliases = []semantic.Style{p.HeaderStyle}
			case "body":
				aliases = []semantic.Style{p.BodyStyle}
			case "footer":
				aliases = []semantic.Style{p.FooterStyle}
			}
			// 普通Style属于section；RootStyle最后覆盖实际portal根。
			ordered := []semantic.Style{base.Styles[part], provider.Styles[part]}
			if part == "section" {
				ordered = append(ordered, defaults.Style)
			}
			ordered = append(ordered, own.Styles[part], local.Styles[part])
			ordered = append(ordered, aliases...)
			styles = append(styles, semanticstyles.OrderedStyle(part, ordered...))
		}
		states = append(states, protocol.SemanticState{Key: strconv.FormatBool(open), ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, own.ClassNames, local.ClassNames), Styles: styles})
	}
	return states, nil
}
