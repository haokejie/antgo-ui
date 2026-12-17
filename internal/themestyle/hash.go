package themestyle

import (
	"strconv"
	"unicode/utf16"
)

// Hash is the UTF-16/low-byte MurmurHash2 primitive used by @emotion/hash 0.8.0
// and Ant Design 6.7.4's CSS-variable style salt. See THIRD_PARTY_NOTICES.md.
func Hash(text string) string {
	s := utf16.Encode([]rune(text))
	var h uint32
	i := 0
	for ; i+4 <= len(s); i += 4 {
		k := uint32(s[i]&255) | uint32(s[i+1]&255)<<8 | uint32(s[i+2]&255)<<16 | uint32(s[i+3]&255)<<24
		k *= 0x5bd1e995
		k ^= k >> 24
		h = k*0x5bd1e995 ^ h*0x5bd1e995
	}
	if len(s)-i >= 3 {
		h ^= uint32(s[i+2]&255) << 16
	}
	if len(s)-i >= 2 {
		h ^= uint32(s[i+1]&255) << 8
	}
	if len(s)-i >= 1 {
		h ^= uint32(s[i] & 255)
		h *= 0x5bd1e995
	}
	h ^= h >> 13
	h *= 0x5bd1e995
	h ^= h >> 15
	return strconv.FormatUint(uint64(h), 36)
}

func HashClass(prefix string, enabled, development bool) string {
	if !enabled {
		return ""
	}
	name := "css-"
	if development {
		name = "css-dev-only-do-not-override-"
	}
	return name + Hash("6.7.4-true_"+prefix)
}
