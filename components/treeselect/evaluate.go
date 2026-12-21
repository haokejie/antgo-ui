package treeselect

import "github.com/haokejie/antgo-ui/internal/ssreval"

var evaluation = ssreval.New("treeselect", "AntgoTreeSelect", program, nil)
var run = evaluation.Call
