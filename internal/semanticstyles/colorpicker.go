package semanticstyles

import (
	"fmt"
	"github.com/haokejie/antgo-ui/semantic"
)

// ColorPickerSlots maps the native popup default part while retaining local
// popupOverlayInner styles for the caller's real Popover container.
func ColorPickerSlots(value semantic.Slots) (semantic.Slots, error) {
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
