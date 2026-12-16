package datepicker

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/value"
	"net/http"
)

type RangeDateInfo struct {
	Type PanelMode
	From date.Value
}
type RangeRendererConfig struct {
	Version           string
	CellRender        func(context.Context, date.Value, CellInfo) (content.Node, error)
	DateRender        DateRender
	MonthCellRender   MonthCellRender
	TimeCellRender    func(context.Context, value.Value, TimeCellInfo) (content.Node, error)
	PanelRender       func(context.Context, PanelInfo) (templ.Component, error)
	RenderExtraFooter func(context.Context, PanelMode) (content.Node, error)
	DisabledDate      func(context.Context, date.Value, RangeDateInfo) (bool, error)
}
type rangeRendererState struct{ config RangeRendererConfig }
type RangeRenderer struct{ inner *Renderer }

func NewRangeRenderer(path string, p RangeProps, c RangeRendererConfig) (*RangeRenderer, error) {
	props := rangeProps(p)
	props.rangeState.renderer = &rangeRendererState{config: c}
	inner, e := NewRenderer(path, props, RendererConfig{Version: c.Version, CellRender: c.CellRender, DateRender: c.DateRender, MonthCellRender: c.MonthCellRender, PanelRender: c.PanelRender, RenderExtraFooter: c.RenderExtraFooter, TimeCellRender: c.TimeCellRender})
	if e != nil {
		return nil, e
	}
	return &RangeRenderer{inner: inner}, nil
}
func (r *RangeRenderer) Path() string { return r.inner.Path() }
func (r *RangeRenderer) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	r.inner.ServeHTTP(w, req)
}
func (r *RangeRenderer) Range() templ.Component { return r.inner.DatePicker() }
