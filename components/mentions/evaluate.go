package mentions

import "github.com/haokejie/antgo-ui/internal/ssreval"

var evaluation = ssreval.New("mentions", "AntgoMentions", program, nil)
var run = evaluation.Call
