package image

import "github.com/haokejie/antgo-ui/internal/ssreval"

var run = ssreval.New("image", "AntgoImage", program, nil).Call

type ssrLayout struct {
	Percent    *float64 `json:"percent,omitempty"`
	CSS        string   `json:"css"`
	PreviewCSS string   `json:"previewCSS"`
}
