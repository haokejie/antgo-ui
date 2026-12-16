package colorpicker

func clearIndex(disabled bool) string {
	if disabled {
		return "-1"
	}
	return "0"
}
func clearTab(v view) int {
	if v.State.Key == "disabled" {
		return -1
	}
	return 0
}
