package table

import (
	"fmt"
	"slices"
	"strings"
)

func (p PaginationConfig) clone() PaginationConfig {
	p.Placement = slices.Clone(p.Placement)
	p.PageSizeOptions = slices.Clone(p.PageSizeOptions)
	return p
}

type paginationLayout struct {
	top, bottom string
}

func (p PaginationConfig) layout() (paginationLayout, error) {
	placements := p.Placement
	if placements == nil {
		if p.Position == "" {
			return paginationLayout{bottom: "end"}, nil
		}
		placements = []string{p.Position}
	}
	var layout paginationLayout
	for _, placement := range placements {
		if placement == "none" {
			continue
		}
		edge := &layout.bottom
		if strings.HasPrefix(placement, "top") {
			edge = &layout.top
		}
		var align string
		switch placement {
		case "topStart", "bottomStart", "topLeft", "bottomLeft":
			align = "start"
		case "topCenter", "bottomCenter":
			align = "center"
		case "topEnd", "bottomEnd", "topRight", "bottomRight":
			align = "end"
		default:
			return paginationLayout{}, fmt.Errorf("table: invalid pagination placement %q", placement)
		}
		if *edge == "" {
			*edge = align
		}
	}
	return layout, nil
}

// Keep the legacy single position in the wire format. The two controls are
// rendered independently and share the table's current page and size.
func (l paginationLayout) position() string {
	edge, align := "bottom", l.bottom
	if align == "" {
		edge, align = "top", l.top
	}
	switch align {
	case "start":
		return edge + "Left"
	case "center":
		return edge + "Center"
	case "end":
		return edge + "Right"
	default:
		return "none"
	}
}
