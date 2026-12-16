package timeline

import (
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themecss"
	"github.com/haokejie/antgo-ui/semantic"
	"reflect"
	"slices"
)

func validateProps(p Props) error {
	if !slices.Contains([]Mode{"", Start, End, Alternate, Left, Right}, p.Mode) {
		return fmt.Errorf("timeline: invalid Mode %q", p.Mode)
	}
	if !slices.Contains([]Orientation{"", Horizontal, Vertical}, p.Orientation) {
		return fmt.Errorf("timeline: invalid Orientation %q", p.Orientation)
	}
	if !slices.Contains([]config.Variant{"", config.Filled, config.Outlined}, p.Variant) {
		return fmt.Errorf("timeline: invalid Variant %q", p.Variant)
	}
	if _, _, err := semanticstyles.Scalar(p.TitleSpan, ""); err != nil {
		return fmt.Errorf("timeline: TitleSpan: %w", err)
	}
	if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateSlots(semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}, parts...); err != nil {
		return err
	}
	for _, node := range []content.Node{p.Pending, p.PendingDot} {
		if err := node.Validate(); err != nil {
			return err
		}
	}
	return nil
}

func validateItems(items []Item) error {
	for index, item := range items {
		if !slices.Contains([]Placement{"", Start, End}, item.Placement) {
			return fmt.Errorf("timeline: item %d has invalid Placement", index)
		}
		if !slices.Contains([]Position{"", Start, End, Left, Right}, item.Position) {
			return fmt.Errorf("timeline: item %d has invalid Position", index)
		}
		if err := render.Attributes(item.Attrs, "class", "style"); err != nil {
			return err
		}
		if err := semanticstyles.ValidateSlots(semantic.Slots{ClassNames: item.ClassNames, Styles: item.Styles}, itemParts...); err != nil {
			return err
		}
		if err := semanticstyles.ValidateSlots(semantic.Slots{Styles: semantic.Styles{"root": item.Style}}, "root"); err != nil {
			return err
		}
		if item.Color != "" {
			if _, err := themecss.Value(item.Color); err != nil {
				return err
			}
		}
		for _, node := range []content.Node{item.Title, item.Content, item.Icon, item.Label, item.Children, item.Dot} {
			if err := node.Validate(); err != nil {
				return fmt.Errorf("timeline: item %d: %w", index, err)
			}
		}
	}
	return nil
}

func titleStyle(p Props, rootPrefix string) (semantic.Style, error) {
	result := semantic.Style{}
	if p.TitleSpan == nil || p.Mode == Alternate {
		return result, nil
	}
	value, _, err := semanticstyles.Scalar(p.TitleSpan, "")
	if err != nil {
		return nil, err
	}
	if _, err = themecss.Value(value); err != nil {
		return nil, err
	}
	name := "head-span"
	if reflect.TypeOf(p.TitleSpan).Kind() == reflect.String {
		name = "head-span-ptg"
	}
	result["--"+rootPrefix+"-timeline-"+name] = value
	return result, nil
}
