package transfer

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"strconv"
)

var sectionParts = []string{"section", "header", "title", "body", "list", "item", "itemIcon", "itemContent", "footer"}
var publicParts = func() []string {
	out := append([]string{"root", "actions"}, sectionParts...)
	for _, side := range []string{"source", "target"} {
		for _, part := range sectionParts {
			out = append(out, side+"."+part)
		}
	}
	return out
}()

type ListStyleInfo struct{ Direction Direction }

func listStyle(raw any, direction Direction) (semantic.Style, error) {
	switch v := raw.(type) {
	case nil:
		return nil, nil
	case semantic.Style:
		return v, nil
	case func(ListStyleInfo) semantic.Style:
		return v(ListStyleInfo{direction}), nil
	default:
		return nil, fmt.Errorf("transfer: ListStyle needs semantic.Style or func(ListStyleInfo) semantic.Style")
	}
}
func semanticStates[K any](ctx context.Context, p Props[K], defaults *config.TransferConfig) ([]protocol.SemanticState, error) {
	states := []protocol.SemanticState{}
	for _, disabled := range []bool{false, true} {
		raw, err := cloneProps(p)
		if err != nil {
			return nil, err
		}
		raw.Disabled = option.Some(disabled)
		provider, local := semantic.Slots{}, semantic.Slots{}
		if defaults.Resolve.IsSet() {
			v, err := semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: raw})
			if err != nil {
				return nil, err
			}
			provider = v
		}
		if p.ResolveSemantic != nil {
			local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: raw}))
		}
		base := semantic.Slots{ClassNames: defaults.ClassNames, Styles: defaults.Styles}
		own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
		for _, slots := range []semantic.Slots{base, provider, own, local} {
			if err := semanticstyles.ValidateSlots(slots, publicParts...); err != nil {
				return nil, err
			}
		}
		classes := semanticstyles.MergeClasses(base.ClassNames, provider.ClassNames, own.ClassNames, local.ClassNames)
		styles := []protocol.SemanticStyle{}
		for _, part := range []string{"root", "actions"} {
			layers := []semantic.Style{}
			if part == "actions" {
				layers = append(layers, p.OperationStyle)
			}
			layers = append(layers, base.Styles[part])
			if part == "root" {
				layers = append(layers, defaults.Style)
			}
			layers = append(layers, provider.Styles[part], own.Styles[part], local.Styles[part])
			if part == "root" {
				layers = append(layers, p.Style)
			}
			styles = append(styles, semanticstyles.OrderedStyle(part, layers...))
		}
		for _, side := range []string{"source", "target"} {
			direction := Left
			if side == "target" {
				direction = Right
			}
			legacy, err := listStyle(p.ListStyle, direction)
			if err != nil {
				return nil, err
			}
			for _, part := range sectionParts {
				path := side + "." + part
				classes[path] = semanticstyles.MergeClasses(semantic.ClassNames{path: classes[part]}, semantic.ClassNames{path: classes[path]})[path]
				layers := []semantic.Style{}
				if part == "section" {
					layers = append(layers, legacy)
				}
				layers = append(layers, base.Styles[part], provider.Styles[part], own.Styles[part], local.Styles[part], base.Styles[path], provider.Styles[path], own.Styles[path], local.Styles[path])
				styles = append(styles, semanticstyles.OrderedStyle(path, layers...))
			}
		}
		states = append(states, protocol.SemanticState{Key: strconv.FormatBool(disabled), ClassNames: classes, Styles: styles})
	}
	return states, nil
}
