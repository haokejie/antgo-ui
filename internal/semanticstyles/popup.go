package semanticstyles

import (
	"fmt"
	"github.com/haokejie/antgo-ui/semantic"
)

// PopupClassSlots follows the native default part for a string popup class.
// Styles use explicit popup paths and do not have this string overload.
func PopupClassSlots(value semantic.Slots, component string) (semantic.Slots, error) {
	value = semantic.Clone(value)
	if name, present := value.ClassNames["popup"]; present {
		if _, duplicate := value.ClassNames["popup.root"]; duplicate {
			return semantic.Slots{}, fmt.Errorf("%s: popup and popup.root class names cannot be combined in one declaration", component)
		}
		value.ClassNames["popup.root"] = name
		delete(value.ClassNames, "popup")
	}
	return value, nil
}

// PopupPart replaces a nested part's property dictionary at each later layer.
func PopupPart(part string, layers ...semantic.Styles) semantic.Style {
	var result semantic.Style
	for _, layer := range layers {
		if style, present := layer[part]; present {
			result = style
		}
	}
	return MergeStyle(result)
}
