package contents

import (
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/schema/imagepolicy"
	"regexp"
	"strings"
	"unicode/utf8"
)

var imagePolicy = func() struct{ Control, Scheme, Escape, AuthorityEnd, RasterData, VectorData *regexp.Regexp } {
	source := imagepolicy.Source()
	return struct{ Control, Scheme, Escape, AuthorityEnd, RasterData, VectorData *regexp.Regexp }{regexp.MustCompile(source.Control), regexp.MustCompile(source.Scheme), regexp.MustCompile(source.Escape), regexp.MustCompile(source.AuthorityEnd), regexp.MustCompile("(?i)" + source.RasterData), regexp.MustCompile("(?i)" + source.VectorData)}
}()

// ImageURL applies the shared image-context safety profile, not a platform URL
// parser or network/decoder check. A broken image cannot prevent page boot merely
// because Go net/url and the browser's WHATWG parser disagree about its syntax.
func ImageURL(value string) (templ.SafeURL, error) { return ImageURLProfile(value, false) }

// ImageURLProfile permits vector data only for a consumer that declares it.
func ImageURLProfile(value string, vector bool) (templ.SafeURL, error) {
	if !utf8.ValidString(value) || imagePolicy.Control.MatchString(value) {
		return "", fmt.Errorf("content: invalid image URL control or Unicode")
	}
	for i := 0; i < len(value); i++ {
		if value[i] == '%' {
			if i+2 >= len(value) || !imagePolicy.Escape.MatchString(value[i+1:i+3]) {
				return "", fmt.Errorf("content: invalid image URL escape")
			}
			i += 2
		}
	}
	scheme := ""
	rest := value
	if match := imagePolicy.Scheme.FindStringSubmatch(value); match != nil {
		scheme = strings.ToLower(match[1])
		rest = value[len(match[0]):]
	}
	authority := func(tail string) bool {
		if !strings.HasPrefix(tail, "//") {
			return false
		}
		tail = tail[2:]
		if end := imagePolicy.AuthorityEnd.FindStringIndex(tail); end != nil {
			tail = tail[:end[0]]
		}
		return tail != ""
	}
	switch scheme {
	case "http", "https":
		if !authority(rest) {
			return "", fmt.Errorf("content: HTTP image URL requires an authority")
		}
	case "":
		if strings.HasPrefix(rest, "//") && !authority(rest) {
			return "", fmt.Errorf("content: image URL requires an authority")
		}
	case "blob":
	case "data":
		if !imagePolicy.RasterData.MatchString(value) && !(vector && imagePolicy.VectorData.MatchString(value)) {
			return "", fmt.Errorf("content: unsafe data image type")
		}
	default:
		return "", fmt.Errorf("content: unsafe image URL scheme %q", scheme)
	}
	return templ.SafeURL(value), nil
}
