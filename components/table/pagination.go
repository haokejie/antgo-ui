package table

import (
	"context"
	"fmt"
	"slices"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/pagination"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/option"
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

type tablePager struct {
	config PaginationConfig
	layout paginationLayout
}

func (p *tablePager) prepare(ctx context.Context, input any, wire map[string]any) error {
	switch v := input.(type) {
	case nil:
	case bool:
		if v {
			return fmt.Errorf("table: Pagination true is not a configuration")
		}
		return nil
	case PaginationConfig:
		p.config = v
	case *PaginationConfig:
		if v == nil {
			return fmt.Errorf("table: nil PaginationConfig")
		}
		p.config = *v
	default:
		return fmt.Errorf("table: invalid Pagination configuration")
	}

	pg := p.config
	current, controlled, binding, e := control.Resolve(control.WithoutField(ctx), pg.Current, pg.DefaultCurrent, pg.Bind, float64(1))
	if e != nil {
		return e
	}
	size, sizeControlled, sizeBinding, e := control.Resolve(control.WithoutField(ctx), pg.PageSize, pg.DefaultPageSize, pg.PageSizeBind, float64(10))
	if e != nil {
		return e
	}
	p.layout, e = pg.layout()
	if e != nil {
		return e
	}
	v := map[string]any{"current": current, "pageSize": size, "currentControlled": controlled, "pageSizeControlled": sizeControlled, "position": p.layout.position()}
	if binding != nil {
		v["currentBinding"] = binding
	}
	if sizeBinding != nil {
		v["pageSizeBinding"] = sizeBinding
	}
	if n, ok := pg.DefaultCurrent.Get(); ok {
		v["defaultCurrent"] = n
	}
	if n, ok := pg.DefaultPageSize.Get(); ok {
		v["defaultPageSize"] = n
	}
	if show, ok := pg.ShowSizeChanger.(bool); ok {
		v["showSizeChanger"] = show
	}
	if n, ok := pg.Total.Get(); ok {
		v["total"] = n
	}
	if pg.Total.IsNull() {
		return fmt.Errorf("table: Pagination.Total cannot be null")
	}
	if b, e := control.Event(ctx, pg.OnChange); e != nil {
		return e
	} else if b != nil {
		v["onChange"] = b
	}
	if b, e := control.Event(ctx, pg.OnShowSizeChange); e != nil {
		return e
	} else if b != nil {
		v["onShowSizeChange"] = b
	}
	wire["pagination"] = v

	return nil
}

func (p tablePager) controls(id, prefix string, plan nativePlan, count int, capture captureContent) (templ.Component, templ.Component, error) {
	q, pg := plan.Pagination, p.config
	if !q.Enabled || (q.Total <= 0 && count == 0) {
		return templ.NopComponent, templ.NopComponent, nil
	}
	renderPager := func(name, align string) (templ.Component, error) {
		if align == "" {
			return templ.NopComponent, nil
		}
		return capture(name, Role{Owner: id, Part: "pagination"}, pagination.New(pagination.Props{
			ID: id + "-" + name, Current: option.Some(q.Current), PageSize: option.Some(q.PageSize), Total: q.Total,
			Class:           prefix + "-pagination " + prefix + "-pagination-" + align,
			ShowSizeChanger: pg.ShowSizeChanger, Components: pg.Components, PageSizeOptions: pg.PageSizeOptions, HideOnSinglePage: pg.HideOnSinglePage,
		}))
	}
	top, err := renderPager("pagination-top", p.layout.top)
	if err != nil {
		return nil, nil, err
	}
	bottom, err := renderPager("pagination", p.layout.bottom)
	return top, bottom, err
}
