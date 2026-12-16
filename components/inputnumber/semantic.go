package inputnumber

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

func semantics[T any](ctx context.Context, p Props[T], defaults *config.InputNumberConfig, size config.Size, disabled, controls bool, source protocol.VariantSource) ([]protocol.SemanticState, error) {
	variants := []config.Variant{config.Outlined, config.Filled, config.Borderless, config.Underlined}
	if source.Explicit != "" {
		variants = []config.Variant{config.Variant(source.Explicit)}
	} else if source.Borderless {
		variants = []config.Variant{config.Borderless}
	}
	statuses := []string{p.Status}
	if p.Status == "" && control.CurrentStatus(ctx) != nil {
		statuses = []string{"", "success", "warning", "error", "validating"}
	}
	disabledValues := []bool{disabled}
	if !disabled {
		disabledValues = []bool{false, true}
	}
	result := []protocol.SemanticState{}
	for _, off := range disabledValues {
		for _, variant := range variants {
			for _, status := range statuses {
				raw := clone(p)
				raw.Size = size
				raw.Disabled = option.Some(off)
				raw.Status = status
				if off || raw.ReadOnly {
					raw.Controls = false
				} else if raw.Controls == nil {
					raw.Controls = controls
				}
				inherited, local := semantic.Slots{}, semantic.Slots{}
				if defaults.Resolve.IsSet() {
					v, err := semanticstyles.Registry(ctx).Resolve(defaults.Resolve, semantic.Info{Props: clone(raw)})
					if err != nil {
						return nil, err
					}
					inherited = v
				}
				if p.ResolveSemantic != nil {
					local = semantic.Clone(p.ResolveSemantic(semantic.Info{Props: clone(raw)}))
				}
				base := semantic.Slots{ClassNames: defaults.ClassNames, Styles: defaults.Styles}
				own := semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}
				for _, slots := range []semantic.Slots{base, inherited, own, local} {
					if err := semanticstyles.ValidateSlots(slots, parts...); err != nil {
						return nil, err
					}
				}
				styles := []protocol.SemanticStyle{}
				for _, part := range parts {
					ordered := []semantic.Style{base.Styles[part], inherited.Styles[part]}
					if part == "root" {
						ordered = append(ordered, defaults.Style)
					}
					ordered = append(ordered, own.Styles[part], local.Styles[part])
					if part == "root" {
						ordered = append(ordered, p.Style)
					}
					styles = append(styles, semanticstyles.OrderedStyle(part, ordered...))
				}
				result = append(result, protocol.SemanticState{Key: fmt.Sprintf("%t:%s:%s", off, variant, status), ClassNames: semanticstyles.MergeClasses(base.ClassNames, inherited.ClassNames, own.ClassNames, local.ClassNames), Styles: styles})
			}
		}
	}
	return result, nil
}
