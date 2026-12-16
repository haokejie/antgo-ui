package steps

import (
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/semantic"
	"math"
	"slices"
)

var parts = []string{"root", "item", "itemWrapper", "itemIcon", "itemSection", "itemHeader", "itemTitle", "itemSubtitle", "itemContent", "itemRail"}
var itemParts = []string{"root", "wrapper", "icon", "section", "header", "title", "subtitle", "content", "rail"}

func numeric(name string, value float64) error {
	if math.IsNaN(value) || math.IsInf(value, 0) || math.Abs(value) > 9007199254740991 {
		return fmt.Errorf("steps: %s requires a finite safe number", name)
	}
	return nil
}

func validate(p Props) error {
	if !slices.Contains([]Type{"", Default, Dot, Inline, Navigation, Panel}, p.Type) {
		return fmt.Errorf("steps: invalid Type %q", p.Type)
	}
	for _, orientation := range []Orientation{p.Orientation, p.Direction} {
		if !slices.Contains([]Orientation{"", Horizontal, Vertical}, orientation) {
			return fmt.Errorf("steps: invalid orientation %q", orientation)
		}
	}
	for _, placement := range []Placement{p.TitlePlacement, p.LabelPlacement} {
		if !slices.Contains([]Placement{"", TitleHorizontal, TitleVertical}, placement) {
			return fmt.Errorf("steps: invalid title placement %q", placement)
		}
	}
	if !slices.Contains([]config.Variant{"", config.Filled, config.Outlined}, p.Variant) {
		return fmt.Errorf("steps: invalid Variant %q", p.Variant)
	}
	if !slices.Contains([]config.Size{"", config.Small, config.Medium, config.Middle, "default"}, p.Size) {
		return fmt.Errorf("steps: invalid Size %q", p.Size)
	}
	if !validStatus(p.Status) {
		return fmt.Errorf("steps: invalid Status %q", p.Status)
	}
	if p.Current.IsNull() || p.Percent.IsNull() || p.MaxCount.IsNull() || p.Responsive.IsNull() {
		return fmt.Errorf("steps: numeric and boolean declarations cannot be null")
	}
	if p.Bind.IsSet() && p.Current.IsSet() {
		return fmt.Errorf("steps: Current and Bind are mutually exclusive")
	}
	for _, number := range []struct {
		name  string
		value float64
	}{{"Current", p.Current.Or(0)}, {"Initial", p.Initial}, {"Percent", p.Percent.Or(0)}, {"MaxCount", p.MaxCount.Or(0)}, {"Offset", p.Offset}} {
		if err := numeric(number.name, number.value); err != nil {
			return err
		}
	}
	switch p.ProgressDot.(type) {
	case nil, bool, ProgressDotRender:
	default:
		return fmt.Errorf("steps: ProgressDot requires bool or ProgressDotRender")
	}
	if err := render.Attributes(p.Attrs, "id", "class", "style"); err != nil {
		return err
	}
	if err := semanticstyles.ValidateSlots(semantic.Slots{ClassNames: p.ClassNames, Styles: p.Styles}, parts...); err != nil {
		return err
	}
	for i, item := range p.Items {
		if !validStatus(item.Status) {
			return fmt.Errorf("steps: item %d has invalid Status %q", i, item.Status)
		}
		for _, node := range []content.Node{item.Title, item.SubTitle, item.Content, item.Description, item.Icon} {
			if err := node.Validate(); err != nil {
				return fmt.Errorf("steps: item %d: %w", i, err)
			}
		}
		if err := render.Attributes(item.Attrs, "class", "style"); err != nil {
			return err
		}
		if err := semanticstyles.ValidateSlots(semantic.Slots{ClassNames: item.ClassNames, Styles: item.Styles}, itemParts...); err != nil {
			return err
		}
	}
	return nil
}

func validStatus(status Status) bool {
	return slices.Contains([]Status{"", Wait, Process, Finish, Error}, status)
}

func itemContent(item Item) content.Node {
	if item.Content.IsNullish() {
		return item.Description
	}
	return item.Content
}
