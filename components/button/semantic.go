package button

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/buttonfamily"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/searchcontrol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"strconv"
	"strings"
)

func semanticKey(disabled, loading bool, variant string) string {
	return strconv.FormatBool(disabled) + ":" + strconv.FormatBool(loading) + ":" + variant
}

func searchClass(p *searchcontrol.Override, variant string) string {
	if p == nil {
		return ""
	}
	value := p.Class
	if variant != "" {
		value += " " + p.Class + "-" + variant
	}
	return value
}

func resolveAppearance(p Props) (string, Variant) { return resolveAppearanceWithDefaults(p, nil) }

func resolveAppearanceWithDefaults(p Props, defaults *config.ButtonConfig) (string, Variant) {
	if p.Color != "" && p.Variant != "" {
		variant := p.Variant
		if p.Ghost && variant == Solid {
			variant = Outlined
		}
		return p.Color, variant
	}
	color, variant := "default", Outlined
	if p.Type != "" || p.Danger {
		switch p.Type {
		case Primary:
			color, variant = "primary", Solid
		case Dashed:
			variant = DashedVariant
		case Text:
			variant = TextVariant
		case Link:
			color, variant = "link", LinkVariant
		}
		if p.Danger {
			color = "danger"
		}
	} else if p.Variant == Solid {
		color, variant = "primary", Solid
	} else {
		if p.Variant != "" {
			variant = p.Variant
		} else if defaults != nil && defaults.Variant != "" {
			variant = defaults.Variant
		}
		if defaults != nil && defaults.Color != "" && (p.Variant != "" || defaults.Variant != "") {
			color = defaults.Color
		} else if variant == Solid {
			color = "primary"
		}
	}
	if p.Ghost && variant == Solid {
		variant = Outlined
	}
	return color, variant
}

func resolveSemantics(ctx context.Context, raw, resolved Props, defaults *semantic.Config, baseDisabled, initialDisabled bool, presentation *searchcontrol.Override, appearanceDefaults *config.ButtonConfig, family *buttonfamily.Frame) ([]protocol.SemanticState, protocol.SemanticState, error) {
	disabledStates := []bool{baseDisabled}
	// Form pending state also disables a live Button independently of a model
	// condition, so an enabled declaration prepares both effective states.
	if !baseDisabled || family != nil && family.TransientDisabled {
		disabledStates = []bool{false, true}
	}
	initialLoading := resolved.Loading.Active && resolved.Loading.Delay == 0
	loadingStates := []bool{initialLoading}
	if resolved.LoadingWhen.IsSet() || resolved.Loading.Active && resolved.Loading.Delay > 0 || family != nil && family.TransientLoading {
		loadingStates = []bool{false, true}
	}
	variants, selectedVariant := []string{""}, ""
	if presentation != nil {
		variants, selectedVariant = presentation.Variants, presentation.Variant
	}
	states := []protocol.SemanticState{}
	selected := protocol.SemanticState{}
	for _, disabled := range disabledStates {
		for _, loading := range loadingStates {
			for _, variant := range variants {
				localRaw := cloneProps(raw)
				var searchStyles map[string]protocol.SemanticStyle
				if presentation != nil && presentation.Standard {
					var searchState *protocol.SemanticState
					for i := range presentation.Semantics {
						candidate := &presentation.Semantics[i]
						if candidate.Key == strconv.FormatBool(disabled)+":"+variant {
							searchState = candidate
							break
						}
					}
					// Form pending can disable Button without disabling the Search input.
					if searchState == nil && disabled {
						for i := range presentation.Semantics {
							candidate := &presentation.Semantics[i]
							if candidate.Key == "false:"+variant {
								searchState = candidate
								break
							}
						}
					}
					if searchState == nil {
						return nil, selected, fmt.Errorf("button: missing Search semantic props")
					}
					localRaw.ClassNames = Semantic{Root: searchState.ClassNames["button.root"], Icon: searchState.ClassNames["button.icon"], Content: searchState.ClassNames["button.content"]}
					localRaw.Styles = semantic.Styles{}
					searchStyles = map[string]protocol.SemanticStyle{}
					for _, style := range searchState.Styles {
						if strings.HasPrefix(style.Part, "button.") {
							part := strings.TrimPrefix(style.Part, "button.")
							style.Part = part
							searchStyles[part] = style
							localRaw.Styles[part] = semanticstyles.MergeStyle(style.Properties)
						}
					}
				}
				info := cloneProps(localRaw)
				info.Type, info.Color, info.Variant = resolved.Type, resolved.Color, resolved.Variant
				if presentation != nil && presentation.Standard {
					info.Color, info.Variant = standardAppearance(presentation, variant, appearanceDefaults)
				}
				info.Danger = info.Color == "danger"
				info.Shape, info.Size, info.IconPlacement = resolved.Shape, resolved.Size, resolved.IconPlacement
				info.Disabled = option.Some(disabled)
				info.Loading.Active = loading
				info.Class = strings.TrimSpace(searchClass(presentation, variant) + " " + localRaw.Class)
				if presentation != nil && presentation.Standard {
					info.Class = searchClass(presentation, variant)
				}
				provider, slots := semantic.Slots{}, semantic.Slots{}
				if defaults != nil && defaults.Resolve.IsSet() {
					registry := semanticstyles.Registry(ctx)
					if err := registry.Validate(defaults.Resolve, "Button"); err != nil {
						return nil, selected, err
					}
					var err error
					provider, err = registry.Resolve(defaults.Resolve, semantic.Info{Props: cloneProps(info)})
					if err != nil {
						return nil, selected, err
					}
				}
				if raw.ResolveSemantic != nil {
					slots = semantic.Clone(raw.ResolveSemantic(semantic.Info{Props: cloneProps(info)}))
				}
				for _, layer := range []semantic.Slots{provider, slots} {
					if err := semanticstyles.ValidateSlots(layer, "root", "icon", "content"); err != nil {
						return nil, selected, err
					}
				}
				classes := semantic.ClassNames{"root": localRaw.ClassNames.Root, "icon": localRaw.ClassNames.Icon, "content": localRaw.ClassNames.Content}
				if defaults != nil {
					classes = semanticstyles.MergeClasses(defaults.ClassNames, provider.ClassNames, classes)
				} else {
					classes = semanticstyles.MergeClasses(provider.ClassNames, classes)
				}
				classes = semanticstyles.MergeClasses(classes, slots.ClassNames)
				styles := []protocol.SemanticStyle{}
				for _, part := range []string{"root", "icon", "content"} {
					style := semanticstyles.ButtonResolvedPart(part, defaults, provider.Styles[part], localRaw.Styles[part], slots.Styles[part], localRaw.Style)
					if searchStyles != nil {
						base := semanticstyles.ButtonResolvedPart(part, defaults, provider.Styles[part], nil, nil, nil)
						tail := semanticstyles.ButtonResolvedPart(part, nil, nil, nil, slots.Styles[part], localRaw.Style)
						style = semanticstyles.MergeOrderedStyles(part, base, searchStyles[part], tail)
					}
					if family != nil {
						base := semanticstyles.ButtonResolvedPart(part, defaults, provider.Styles[part], localRaw.Styles[part], slots.Styles[part], nil)
						if searchStyles != nil {
							base = semanticstyles.MergeOrderedStyles(part, semanticstyles.ButtonResolvedPart(part, defaults, provider.Styles[part], nil, nil, nil), searchStyles[part], semanticstyles.ButtonResolvedPart(part, nil, nil, nil, slots.Styles[part], nil))
						}
						style = semanticstyles.MergeOrderedStyles(part, base, familyPart(family, part), semanticstyles.ButtonResolvedPart(part, nil, nil, nil, nil, localRaw.Style))
					}
					styles = append(styles, style)
				}
				state := protocol.SemanticState{Key: semanticKey(disabled, loading, variant), ClassNames: classes, Styles: styles}
				states = append(states, state)
				if disabled == initialDisabled && loading == initialLoading && variant == selectedVariant {
					selected = state
				}
			}
		}
	}
	if selected.Key == "" {
		return nil, selected, fmt.Errorf("button: missing finite semantic selection")
	}
	return states, selected, semanticstyles.Validate(states, "root", "icon", "content")
}

func familyPart(frame *buttonfamily.Frame, part string) protocol.SemanticStyle {
	for _, style := range frame.OrderedStyles {
		if style.Part == part {
			return style
		}
	}
	return protocol.SemanticStyle{Part: part, Properties: map[string]string{}}
}

func standardAppearance(p *searchcontrol.Override, variant string, defaults *config.ButtonConfig) (string, Variant) {
	props := Props{Color: "default"}
	if p.WithButton {
		props.Color, props.Variant = "primary", Solid
	}
	if variant == "borderless" || variant == "filled" || variant == "underlined" {
		props.Variant = TextVariant
	}
	return resolveAppearanceWithDefaults(props, defaults)
}
