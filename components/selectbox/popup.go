package selectbox

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/popupalign"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"regexp"
	"strings"
)

type PopupAlign = popupalign.Align
type PopupOverflow = popupalign.Overflow

var placementName = regexp.MustCompile(`^[a-zA-Z][a-zA-Z0-9_-]*$`)

func configurePopup[T any](wire *protocol.SelectBoxConfig, p Props[T]) error {
	if p.PopupContainer != "" {
		wire.PopupContainer = p.PopupContainer
	}
	if p.TransitionName.IsNull() {
		return fmt.Errorf("selectbox: null TransitionName")
	}
	if name, defined := p.TransitionName.Get(); defined {
		if strings.ContainsAny(name, " \t\n\r\f") {
			return fmt.Errorf("selectbox: TransitionName requires a single class name")
		}
		wire.TransitionName = &name
	}
	if strings.ContainsAny(p.Animation, " \t\n\r\f") {
		return fmt.Errorf("selectbox: Animation requires a single class name")
	}
	if p.Animation != "" {
		wire.Animation = &p.Animation
	}
	if p.PopupAlign != nil {
		align, err := popupalign.Encode("selectbox", *p.PopupAlign)
		if err != nil {
			return err
		}
		wire.PopupAlign = &align
	}
	if p.BuiltinPlacements != nil {
		if _, ok := p.BuiltinPlacements[wire.Placement]; !ok {
			return fmt.Errorf("selectbox: missing builtin placement %q", wire.Placement)
		}
		wire.BuiltinPlacements = make(map[string]protocol.TooltipAlign, len(p.BuiltinPlacements))
		for name, rule := range p.BuiltinPlacements {
			if !placementName.MatchString(name) || len(rule.Points) != 2 {
				return fmt.Errorf("selectbox: invalid builtin placement %q", name)
			}
			align, err := popupalign.Encode("selectbox", rule)
			if err != nil {
				return err
			}
			wire.BuiltinPlacements[name] = align
		}
	}
	for _, action := range p.ShowAction {
		switch action {
		case "focus":
			open := true
			wire.OpenOnFocus = &open
		case "click":
		default:
			return fmt.Errorf("selectbox: unknown ShowAction %q", action)
		}
	}
	switch scrollbar := p.ShowScrollBar.(type) {
	case nil:
	case bool:
		wire.ShowScrollBar = &scrollbar
	case string:
		if scrollbar != "optional" {
			return fmt.Errorf("selectbox: ShowScrollBar requires true, false or optional")
		}
	default:
		return fmt.Errorf("selectbox: ShowScrollBar requires true, false or optional")
	}
	return nil
}
