package timeline

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
)

var parts = []string{"root", "item", "itemWrapper", "itemIcon", "itemSection", "itemHeader", "itemTitle", "itemContent", "itemRail"}
var itemParts = []string{"root", "wrapper", "icon", "section", "header", "title", "subtitle", "content", "rail"}

func semanticPlans(ctx context.Context, p Props, defaults *semantic.Config, prefix string) (semantic.ClassNames, []protocol.SemanticStyle, error) {
	provider, local := semantic.Slots{}, semantic.Slots{}
	var err error
	if defaults.Resolve.IsSet() {
		provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(p)})
		if err != nil {
			return nil, nil, err
		}
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(p)}))
	}
	for _, slots := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err := semanticstyles.ValidateSlots(slots, parts...); err != nil {
			return nil, nil, err
		}
	}
	classes := semantic.ClassNames{}
	for part, suffix := range map[string]string{"item": "item", "itemTitle": "item-title", "itemIcon": "item-icon", "itemContent": "item-content", "itemRail": "item-rail", "itemWrapper": "item-wrapper", "itemSection": "item-section", "itemHeader": "item-header"} {
		classes[part] = prefix + "-" + suffix
	}
	classes = semanticstyles.MergeClasses(classes, defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames)
	styles := make([]protocol.SemanticStyle, 0, len(parts))
	for _, part := range parts {
		layers := []semantic.Style{defaults.Styles[part], provider.Styles[part]}
		if part == "root" {
			layers = append(layers, defaults.Style)
		}
		layers = append(layers, p.Styles[part], local.Styles[part])
		if part == "root" {
			layers = append(layers, p.Style)
		}
		styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
	}
	state := protocol.SemanticState{Key: "static", ClassNames: classes, Styles: styles}
	return classes, styles, semanticstyles.Validate([]protocol.SemanticState{state}, parts...)
}
