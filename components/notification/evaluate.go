package notification

import "github.com/haokejie/antgo-ui/internal/ssreval"

var run = ssreval.New("notification", "AntgoNotification", program, nil).Call
