package calendar

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

type headerView struct {
	Owner, ID, Prefix string
	State             protocol.SemanticState
	Year, Month, Mode templ.Component
	ShowMonth         bool
}
