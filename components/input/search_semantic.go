package input

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"maps"
	"strconv"
	"strings"
)

var searchParts = []string{"root", "input", "prefix", "suffix", "clear", "count", "button.root", "button.icon", "button.content"}

func cloneSearchProps(p SearchProps) SearchProps {
	p.Props = cloneProps(p.Props)
	p.ButtonStyle = maps.Clone(p.ButtonStyle)
	return p
}
func searchSlots(slots semantic.Slots) (semantic.Slots, error) {
	slots = semantic.Clone(slots)
	if value, ok := slots.ClassNames["button"]; ok {
		if _, both := slots.ClassNames["button.root"]; both {
			return slots, fmt.Errorf("Search: button and button.root class aliases conflict")
		}
		slots.ClassNames["button.root"] = value
		delete(slots.ClassNames, "button")
	}
	if value, ok := slots.Styles["button"]; ok {
		if _, both := slots.Styles["button.root"]; both {
			return slots, fmt.Errorf("Search: button and button.root style aliases conflict")
		}
		slots.Styles["button.root"] = value
		delete(slots.Styles, "button")
	}
	return slots, semanticstyles.ValidateSlots(slots, searchParts...)
}
func searchVariant(ctx context.Context, p SearchProps, settings config.Resolved) (config.Variant, bool) {
	var component config.Variant
	if settings.InputSearch != nil {
		component = settings.InputSearch.Variant
	}
	value := variantcontext.Resolve(ctx, p.Variant, p.Bordered, component, settings.Variant)
	configured := p.Variant != "" || p.Bordered.IsSet() && !p.Bordered.Or(true) || component != "" || settings.Variant != ""
	if form := variantcontext.Current(ctx); form != nil && form.Variant != "" {
		configured = true
	}
	return value, configured
}
func searchStateKey(disabled bool, variant string) string {
	return strconv.FormatBool(disabled) + ":" + variant
}

func resolveSearchSemantics(ctx context.Context, raw SearchProps, settings config.Resolved, size string, baseDisabled, conditional, initialDisabled bool, variant config.Variant, configured bool) ([]protocol.SemanticState, protocol.SemanticState, error) {
	defaults := &semantic.Config{}
	if settings.InputSearch != nil {
		defaults = &settings.InputSearch.Config
	}
	variants := []string{"", "outlined", "borderless", "filled", "underlined"}
	if raw.Variant != "" {
		variants = []string{string(raw.Variant)}
	} else if v, ok := raw.Bordered.Get(); ok && !v {
		variants = []string{"borderless"}
	}
	disabledStates := []bool{baseDisabled}
	if conditional && !baseDisabled {
		disabledStates = []bool{false, true}
	}
	initialVariant := ""
	if configured {
		initialVariant = string(variant)
	}
	selected := protocol.SemanticState{}
	states := []protocol.SemanticState{}
	for _, disabled := range disabledStates {
		for _, v := range variants {
			info := cloneSearchProps(raw)
			info.Size, info.Disabled, info.Variant = size, option.Some(disabled), config.Variant(v)
			if info.EnterButton == nil {
				info.EnterButton = false
			}
			if node, ok := info.EnterButton.(content.Node); ok && !node.IsSet() {
				info.EnterButton = false
			}
			provider, local := semantic.Slots{}, semantic.Slots{}
			if defaults.Resolve.IsSet() {
				registry := semanticstyles.Registry(ctx)
				if err := registry.Validate(defaults.Resolve, "InputSearch"); err != nil {
					return nil, selected, err
				}
				var err error
				provider, err = registry.Resolve(defaults.Resolve, semantic.Info{Props: cloneSearchProps(info)})
				if err != nil {
					return nil, selected, err
				}
			}
			if raw.ResolveSemantic != nil {
				local = semantic.Clone(raw.ResolveSemantic(semantic.Info{Props: cloneSearchProps(info)}))
			}
			layers := []semantic.Slots{{ClassNames: defaults.ClassNames, Styles: defaults.Styles}, provider, {ClassNames: raw.ClassNames, Styles: raw.Styles}, local}
			for i := range layers {
				var err error
				layers[i], err = searchSlots(layers[i])
				if err != nil {
					return nil, selected, err
				}
			}
			classes := semanticstyles.MergeClasses(layers[0].ClassNames, layers[1].ClassNames, layers[2].ClassNames, layers[3].ClassNames, semantic.ClassNames{"button.root": raw.ButtonClassNames.Root, "button.icon": raw.ButtonClassNames.Icon, "button.content": raw.ButtonClassNames.Content})
			styles := []protocol.SemanticStyle{}
			for _, part := range searchParts {
				if strings.HasPrefix(part, "button.") {
					// Upstream merges one level at button: replacing a subslot replaces
					// its whole CSS object, rather than deep-merging declarations.
					var value semantic.Style
					for _, layer := range layers {
						if next, ok := layer.Styles[part]; ok {
							value = maps.Clone(next)
						}
					}
					var ordinary semantic.Style
					if part == "button.root" {
						ordinary = raw.ButtonStyle
					}
					style := semanticstyles.ButtonPart(strings.TrimPrefix(part, "button."), nil, value, ordinary)
					style.Part = part
					styles = append(styles, style)
					continue
				}
				values := []semantic.Style{layers[0].Styles[part], layers[1].Styles[part]}
				if part == "root" {
					values = append(values, defaults.Style)
				}
				values = append(values, layers[2].Styles[part], layers[3].Styles[part])
				if part == "root" {
					values = append(values, raw.Style)
				}
				styles = append(styles, semanticstyles.OrderedStyle(part, values...))
			}
			state := protocol.SemanticState{Key: searchStateKey(disabled, v), ClassNames: classes, Styles: styles}
			states = append(states, state)
			if disabled == initialDisabled && v == initialVariant {
				selected = state
			}
		}
	}
	if selected.Key == "" {
		return nil, selected, fmt.Errorf("Search: missing initial semantic state")
	}
	return states, selected, semanticstyles.Validate(states, searchParts...)
}

func searchInputProps(raw Props, state protocol.SemanticState) Props {
	raw = cloneProps(raw)
	raw.ClassNames = semantic.ClassNames{}
	raw.Styles = semantic.Styles{}
	for _, part := range parts {
		if part == "root" {
			continue
		}
		raw.ClassNames[part] = state.ClassNames[part]
	}
	for _, style := range state.Styles {
		if style.Part != "root" && !strings.HasPrefix(style.Part, "button.") {
			raw.Styles[style.Part] = maps.Clone(style.Properties)
		}
	}
	return raw
}
