package cascader

import "github.com/haokejie/antgo-ui/internal/ssreval"

var evaluation = ssreval.New("cascader", "AntgoCascader", program, nil)
var run = evaluation.Call
