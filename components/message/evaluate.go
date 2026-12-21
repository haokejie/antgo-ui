package message

import "github.com/haokejie/antgo-ui/internal/ssreval"

var run = ssreval.New("message", "AntgoMessage", program, nil).Call
