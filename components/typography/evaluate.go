package typography

import "github.com/haokejie/antgo-ui/internal/ssreval"

var evaluation = ssreval.New("typography", "AntgoTypography", program, nil)
var evaluate = evaluation.Call
