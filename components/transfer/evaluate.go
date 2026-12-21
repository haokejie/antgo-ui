package transfer

import "github.com/haokejie/antgo-ui/internal/ssreval"

var evaluation = ssreval.New("transfer", "AntgoTransfer", program, nil)
var run = evaluation.Call
