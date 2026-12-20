package semanticstyles

import (
	"encoding/json"
	"strconv"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/themecss"
)

// PreviewDimension sizes the single visible portal until the client measures
// its container. Responsive widths are resolved after mount.
func PreviewDimension(id, part, property string, dimension protocol.ComputedValue) (string, error) {
	var size string
	switch dimension.Kind {
	case "string":
		if err := json.Unmarshal(dimension.Scalar, &size); err != nil {
			return "", err
		}
		if part == "drawer-wrapper" {
			switch size {
			case "large":
				size = "736px"
			case "default":
				size = "378px"
			default:
				if _, err := strconv.ParseFloat(size, 64); err == nil {
					size += "px"
				}
			}
		}
	case "number":
		size = *dimension.Number + "px"
	default:
		return "", nil
	}
	size, err := themecss.Value(size)
	if err != nil {
		return "", err
	}
	owner := Quote(id)
	return `[data-antgo-initial-overlay="` + owner + `"] [data-antgo-` + part + `="` + owner + `"]{` + property + `:` + size + `!important}`, nil
}
