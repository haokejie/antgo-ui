package semanticstyles

import (
	"fmt"
	"github.com/haokejie/antgo-ui/semantic"
)

// ColorPickerSlots normalizes the popup alias. Legacy styles remain separate
// until all provider and component layers have been resolved.
func ColorPickerSlots(value semantic.Slots) (semantic.Slots, error) {
	if _, invalid := value.ClassNames["popupOverlayInner"]; invalid {
		return semantic.Slots{}, fmt.Errorf("colorpicker: popupOverlayInner is a style alias only")
	}
	value = semantic.Clone(value)
	if name, present := value.ClassNames["popup"]; present {
		if _, duplicate := value.ClassNames["popup.root"]; duplicate {
			return semantic.Slots{}, fmt.Errorf("colorpicker: popup and popup.root class names cannot be combined")
		}
		value.ClassNames["popup.root"] = name
		delete(value.ClassNames, "popup")
	}
	if style, present := value.Styles["popup"]; present {
		if _, duplicate := value.Styles["popup.root"]; duplicate {
			return semantic.Slots{}, fmt.Errorf("colorpicker: popup and popup.root styles cannot be combined")
		}
		value.Styles["popup.root"] = style
		delete(value.Styles, "popup")
	}
	return value, nil
}
