// Package splitter 提供可拖动、折叠的横向或纵向面板。
package splitter

import (
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

type Orientation string

const (
	Horizontal Orientation = "horizontal"
	Vertical   Orientation = "vertical"
)

type CollapseIcons struct{ Start, End content.Node }
type CollapseConfig struct {
	Motion bool
	Icon   *CollapseIcons
}
type PanelCollapse struct {
	Start, End option.Value[bool]
	// nil使用auto；其余接受bool或字符串auto。
	ShowCollapsibleIcon any
}

type PanelProps struct {
	Key     key.Value
	Content content.Node
	Class   string
	Style   semantic.Style
	// number为像素，string保留原生百分比/数字字符串。value.Value可显式保留null。
	Size, DefaultSize, Min, Max any
	Resizable                   option.Value[bool]
	BindResizable               state.Binding[bool]
	Collapsible                 any
	DestroyOnHidden             option.Value[bool]
}

type Collapse struct {
	Collapsed []bool    `json:"collapsed"`
	Sizes     []float64 `json:"sizes"`
}

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Items                           []PanelProps
	Orientation, Layout             Orientation
	Vertical                        option.Value[bool]
	Lazy, DestroyOnHidden           bool
	Collapsible                     *CollapseConfig
	CollapsibleIcon                 *CollapseIcons
	DraggerIcon                     content.Node
	BindReset                       state.Binding[bool]
	// Bind控制所有面板尺寸，与任何显式Panel.Size互斥；长度须等于面板数。
	Bind                                 state.Binding[[]float64]
	OnResizeStart, OnResize, OnResizeEnd event.Binding[[]float64]
	OnCollapse                           event.Binding[Collapse]
	OnDraggerDoubleClick                 event.Binding[int]
	ClassNames                           semantic.ClassNames
	Styles                               semantic.Styles
	Style                                semantic.Style
	ResolveSemantic                      semantic.Resolver
}

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id} }
func (r Ref) ID() string   { return r.id }
