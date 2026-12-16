package table

import (
	"fmt"
	"github.com/haokejie/antgo-ui/components/grid"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

func validBreakpoint(value string) bool {
	switch grid.Breakpoint(value) {
	case grid.XS, grid.SM, grid.MD, grid.LG, grid.XL, grid.XXL, grid.XXXL:
		return true
	default:
		return false
	}
}

func validateScreens(view protocol.TableRenderContext) error {
	seen := map[string]bool{}
	for _, point := range view.Screens {
		if !validBreakpoint(point) || seen[point] {
			return fmt.Errorf("table: invalid or duplicate renderer breakpoint %q", point)
		}
		seen[point] = true
	}
	return nil
}
