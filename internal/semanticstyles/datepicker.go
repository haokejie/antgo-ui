package semanticstyles

import "github.com/haokejie/antgo-ui/semantic"

// DatePickerSlots maps the native legacy popup class to its canonical flat part.
func DatePickerSlots(value semantic.Slots) (semantic.Slots, error) {
	return PopupClassSlots(value, "datepicker")
}

func DatePickerPopupPart(part string, layers ...semantic.Styles) semantic.Style {
	return PopupPart(part, layers...)
}
