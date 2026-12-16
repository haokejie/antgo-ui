package selectbox

import (
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themecss"
	"sort"
	"strings"
)

// Ordinary Option styles follow the native spread after semantic declarations.
// A dedicated owner keeps their fixed plan independent of mutable popup geometry.
func optionPresentationCSS(owner string, records []optionStyle) (string, error) {
	var out strings.Builder
	for _, record := range records {
		style := record.Style
		keys := make([]string, 0, len(style))
		for key := range style {
			keys = append(keys, key)
		}
		sort.Strings(keys)
		var declarations strings.Builder
		for _, key := range keys {
			if err := semanticstyles.ValidateProperty(key); err != nil {
				return "", err
			}
			value, err := themecss.Value(style[key])
			if err != nil {
				return "", err
			}
			if value != "" {
				declarations.WriteString(key + ":" + value + ";")
			}
		}
		if declarations.Len() > 0 {
			base := strings.Repeat(`[data-antgo-select-owner="`+semanticstyles.Quote(owner)+`"]`, 9)
			for _, part := range []string{"value", "option"} {
				out.WriteString(base + `[data-antgo-select-` + part + `-style="` + semanticstyles.Quote(record.Key) + `"]{` + declarations.String() + `}`)
			}
		}
	}
	return out.String(), nil
}
