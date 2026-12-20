// Package calendar provides the shared date/month panel and native header controls.
package calendar

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/locale"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Mode string

const (
	Month Mode = "month"
	Year  Mode = "year"
)

type ClockDomain = date.ClockDomain

type ClockPolicy = date.ClockPolicy

const (
	ClockBrowser     = date.ClockBrowser
	ClockZone        = date.ClockZone
	ClockUTC         = date.ClockUTC
	ClockFixedOffset = date.ClockFixedOffset
	ClockSnapshot    = date.ClockSnapshot
)

type Source string

const (
	FromYear      Source = "year"
	FromMonth     Source = "month"
	FromDate      Source = "date"
	FromCustomize Source = "customize"
)

type Change struct {
	Value date.Value `json:"value"`
}
type PanelChange struct {
	Value date.Value `json:"value"`
	Mode  Mode       `json:"mode"`
}
type Select struct {
	Value  date.Value `json:"value"`
	Source Source     `json:"source"`
}
type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }

type Role struct{ Owner, CellKey, Type, Part string }
type roleKey struct{}

func ContentRole(ctx context.Context) Role { v, _ := ctx.Value(roleKey{}).(Role); return v }

type Cell struct {
	Value   date.Value
	Mode    Mode
	Content content.Node
	Full    bool
}
type CellInfo struct {
	Today  date.Value
	Type   string
	Locale locale.Locale
	origin templ.Component
}

func (i CellInfo) Origin() templ.Component { return i.origin }

type HeaderInfo struct {
	Value date.Value
	Type  Mode
	owner string
}

func (i HeaderInfo) Change(value date.Value) event.Action {
	return event.NewCommand("calendar.control", i.owner, map[string]any{"action": "change", "value": value})
}
func (i HeaderInfo) ChangeMode(mode Mode) event.Action {
	return event.NewCommand("calendar.control", i.owner, map[string]any{"action": "mode", "mode": mode})
}

type RendererConfig struct {
	Version                    string
	CellRender, FullCellRender func(context.Context, date.Value, CellInfo) (content.Node, error)
	// Deprecated: use CellRender or FullCellRender with CellInfo.Type.
	DateCellRender, MonthCellRender         func(context.Context, date.Value) (content.Node, error)
	DateFullCellRender, MonthFullCellRender func(context.Context, date.Value) (content.Node, error)
	HeaderRender                            func(context.Context, HeaderInfo) (templ.Component, error)
	DisabledDate                            func(context.Context, date.Value) (bool, error)
}
type Props struct {
	// RenderMode selects where initial content is rendered. Omit it to inherit.
	RenderMode                      rendering.Mode
	ID, PrefixCls, Class, RootClass string
	Ref                             Ref
	Key                             key.Value
	Value, DefaultValue             date.Value
	Bind                            state.Binding[date.Value]
	Mode                            option.Value[Mode]
	BindMode                        state.Binding[Mode]
	Now                             date.Value
	Clock                           ClockPolicy
	Fullscreen                      option.Value[bool]
	ShowWeek                        bool
	ValidRange                      *[2]date.Value
	DisabledDate                    expr.Expression
	Locale                          locale.Locale
	Cells                           []Cell
	Style                           semantic.Style
	ClassNames                      semantic.ClassNames
	Styles                          semantic.Styles
	ResolveSemantic                 semantic.Resolver
	OnChange                        event.Binding[Change]
	OnPanelChange                   event.Binding[PanelChange]
	OnSelect                        event.Binding[Select]
	renderer                        *rendererState
}
