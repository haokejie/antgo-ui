package tour

import "github.com/haokejie/antgo-ui/internal/ssreval"

var evaluation = ssreval.New("tour", "AntgoTour", program, nil)
var run = evaluation.Call
