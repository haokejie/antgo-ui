package listy

import "github.com/haokejie/antgo-ui/internal/ssreval"

var evaluation = ssreval.New("listy", "AntgoListy", program, nil)
var run = evaluation.Call
