package buttonfamily

// ContentPart is passed only to the declared child root of a Button.
type ContentPart struct {
	Owner, SearchOwner, FixedClass, Class string
	AutoSpace                             bool
}

// SpaceLabel uses Ant Design 6.6.7's exact two-character range.
func SpaceLabel(s string) (string, bool) {
	if len(s) != 6 {
		return s, false
	}
	r := []rune(s)
	if len(r) != 2 || r[0] < '\u4e00' || r[0] > '\u9fa5' || r[1] < '\u4e00' || r[1] > '\u9fa5' {
		return s, false
	}
	return s[:3] + " " + s[3:], true
}
