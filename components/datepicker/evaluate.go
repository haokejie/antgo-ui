package datepicker

import (
	"github.com/haokejie/antgo-ui/internal/dateengine"
	"github.com/haokejie/antgo-ui/internal/ssreval"
)

var evaluation = ssreval.New("datepicker", "AntgoDatePicker", program, dateengine.InstallZoneResolver)
var run = evaluation.Call
