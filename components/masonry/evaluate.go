package masonry

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/ssreval"
)

var evaluation = ssreval.New("masonry", "AntgoMasonry", program, nil)
var run = evaluation.Call

type ssrLayout struct {
	Columns float64                  `json:"columns"`
	Height  float64                  `json:"height"`
	CSS     string                   `json:"css"`
	Styles  []protocol.SemanticState `json:"styles"`
	Parts   []string                 `json:"parts"`
}
