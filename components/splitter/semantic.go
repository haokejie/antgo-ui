package splitter

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

var parts = []string{"root", "panel", "dragger.default", "dragger.active"}

func semanticParts(count int, lazy bool) []string {
	result := append([]string{}, parts...)
	for index := 0; index < count; index++ {
		result = append(result, fmt.Sprintf("panel-%d", index))
	}
	if lazy {
		for index := 0; index < count-1; index++ {
			result = append(result, fmt.Sprintf("preview-%d", index))
		}
	}
	return result
}
func semanticState(ctx context.Context, p Props, defaults *semantic.Config) (protocol.SemanticState, error) {
	raw := clone(p)
	raw.Orientation = orientation(p)
	raw.Vertical = someBool(raw.Orientation == Vertical)
	provider, local := semantic.Slots{}, semantic.Slots{}
	if defaults.Resolve.IsSet() {
		v, err := semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: clone(raw)})
		if err != nil {
			return protocol.SemanticState{}, err
		}
		provider = v
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: clone(raw)}))
	}
	base := semantic.Slots{ClassNames: normalizeClasses(defaults.ClassNames), Styles: defaults.Styles}
	provider.ClassNames = normalizeClasses(provider.ClassNames)
	declared := semantic.Slots{ClassNames: normalizeClasses(p.ClassNames), Styles: p.Styles}
	local.ClassNames = normalizeClasses(local.ClassNames)
	for _, slots := range []semantic.Slots{base, provider, declared, local} {
		if err := semanticstyles.ValidateSlots(slots, parts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	styles := []protocol.SemanticStyle{semanticstyles.OrderedStyle("root", base.Styles["root"], provider.Styles["root"], defaults.Style, declared.Styles["root"], local.Styles["root"], p.Style)}
	for _, part := range []string{"dragger.default", "dragger.active"} {
		styles = append(styles, semanticstyles.OrderedStyle(part, base.Styles[part], provider.Styles[part], declared.Styles[part], local.Styles[part]))
	}
	for index, item := range p.Items {
		styles = append(styles, semanticstyles.OrderedStyle(fmt.Sprintf("panel-%d", index), base.Styles["panel"], provider.Styles["panel"], declared.Styles["panel"], local.Styles["panel"], item.Style))
	}
	return protocol.SemanticState{Key: "static", ClassNames: semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, declared.ClassNames, local.ClassNames), Styles: styles}, nil
}
