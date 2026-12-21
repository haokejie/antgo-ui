package modal

import "github.com/haokejie/antgo-ui/internal/ssreval"

var methodRun = ssreval.New("modal method", "AntgoModalMethod", methodProgram, nil).Call
