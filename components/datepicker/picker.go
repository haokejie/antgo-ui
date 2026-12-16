package datepicker

import "fmt"

func resolvedPicker(p Props) (PanelMode, error) {
	if p.timePicker {
		if p.Picker != "" {
			return "", fmt.Errorf("timepicker: Picker is owned by the TimePicker family")
		}
		return Time, nil
	}
	if p.Picker == "" {
		return Date, nil
	}
	switch p.Picker {
	case Date, Month, Quarter, Year, Week:
		return p.Picker, nil
	default:
		return "", fmt.Errorf("datepicker: Picker must be date, month, quarter, year or week")
	}
}

func validPanelMode(mode PanelMode, time bool) bool {
	switch mode {
	case Date, Month, Year, Decade, Quarter, Week:
		return true
	case Time:
		return time
	}
	return false
}
