package app

import "github.com/haokejie/antgo-ui/internal/ssreval"

var run = ssreval.New("app", "AntgoApp", program, nil).Call
