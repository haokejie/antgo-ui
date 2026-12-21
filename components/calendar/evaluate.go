package calendar

import (
	"github.com/haokejie/antgo-ui/internal/dateengine"
	"github.com/haokejie/antgo-ui/internal/ssreval"
)

var evaluation = ssreval.New("calendar", "AntgoCalendar", program, dateengine.InstallZoneResolver)
var run = evaluation.Call
