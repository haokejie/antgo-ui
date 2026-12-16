package steps

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/stepscontext"
	"github.com/haokejie/antgo-ui/semantic"
	"strings"
)

const ownerWeight = 8

func itemPart(index int, part string) string {
	if index < 0 {
		return fmt.Sprintf("item-ellipsis-%d-%s", -index-1, part)
	}
	return fmt.Sprintf("item-%d-%s", index, part)
}

func publicPart(part string) string {
	if part == "root" {
		return "item"
	}
	return "item" + strings.ToUpper(part[:1]) + part[1:]
}

func semanticState(ctx context.Context, p Props, defaults *semantic.Config, key string, ordinary semantic.Style) (protocol.SemanticState, error) {
	adapterStyles := map[string]protocol.SemanticStyle{}
	if frame := stepscontext.Current(ctx); frame != nil {
		for _, style := range frame.OrderedStyles {
			adapterStyles[style.Part] = style
		}
	}
	provider, local := semantic.Slots{}, semantic.Slots{}
	var err error
	if defaults.Resolve.IsSet() {
		provider, err = semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(p)})
		if err != nil {
			return protocol.SemanticState{}, err
		}
	}
	if p.ResolveSemantic != nil {
		local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: cloneProps(p)}))
	}
	for _, slots := range []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: p.ClassNames, Styles: p.Styles}, local} {
		if err := semanticstyles.ValidateSlots(slots, parts...); err != nil {
			return protocol.SemanticState{}, err
		}
	}
	mergedClasses := semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, p.ClassNames, local.ClassNames)
	state := protocol.SemanticState{Key: key, ClassNames: map[string]string{"root": mergedClasses["root"]}, Styles: []protocol.SemanticStyle{
		semanticstyles.MergeOrderedStyles("root", semanticstyles.OrderedStyle("root", ordinary, defaults.Styles["root"], provider.Styles["root"], defaults.Style, p.Styles["root"], local.Styles["root"]), adapterStyles["root"], semanticstyles.OrderedStyle("root", p.Style)),
	}}
	allowed := []string{"root"}
	for n := 0; n < len(p.Items)+2; n++ {
		index, item := n, Item{}
		if n < len(p.Items) {
			item = p.Items[n]
		} else {
			index = -(n - len(p.Items)) - 1
		}
		for _, part := range itemParts {
			name, inherited := itemPart(index, part), publicPart(part)
			allowed = append(allowed, name)
			classes := semantic.ClassNames{"part": mergedClasses[inherited]}
			if part == "icon" {
				classes["part"] = "ant-wave-target " + classes["part"]
			}
			state.ClassNames[name] = semanticstyles.MergeClasses(classes, semantic.ClassNames{"part": item.ClassNames[part]})["part"]
			layers := []semantic.Style{item.Styles[part]}
			if part == "root" {
				layers = append(layers, item.Style)
			}
			state.Styles = append(state.Styles, semanticstyles.MergeOrderedStyles(name, semanticstyles.OrderedStyle(name, defaults.Styles[inherited], provider.Styles[inherited], p.Styles[inherited], local.Styles[inherited]), adapterStyles[inherited], semanticstyles.OrderedStyle(name, layers...)))
		}
	}
	return state, semanticstyles.Validate([]protocol.SemanticState{state}, allowed...)
}
