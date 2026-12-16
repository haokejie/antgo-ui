// Package anchor provides scrolling navigation and real Go/templ link titles.
package anchor

import (
	"github.com/haokejie/antgo-ui/container"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
)

type Direction string

const (
	Vertical   Direction = "vertical"
	Horizontal Direction = "horizontal"
)

type ClickOptions struct{ PreventDefault, StopPropagation bool }

// Title retains scalar/array values. Go content is undefined, with TitleID
// identifying the actual title node and its corresponding Go item declaration.
type Click struct {
	Event   event.DOMEvent `json:"event"`
	Href    string         `json:"href"`
	Title   value.Value    `json:"title"`
	TitleID string         `json:"titleID"`
}

type LinkProps struct {
	ID, Class, PrefixCls string
	Key                  key.Value
	Href, Target         string
	// Title accepts content.Node, templ.Component, scalars or arrays of titles.
	Title        any
	Replace      option.Value[bool]
	TargetOffset option.Value[float64]
}

type Item struct {
	ID, Class, PrefixCls string
	Key                  key.Value
	Href, Target         string
	Title                any
	Replace              option.Value[bool]
	TargetOffset         option.Value[float64]
	Children             []Item
}

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Key                             key.Value
	Items                           []Item
	Direction                       Direction
	// Affix accepts bool or *affix.Props; nil uses the native true default.
	// Omitted Affix OffsetTop and Target inherit Anchor; explicitly set fields override them.
	Affix                           any
	ShowInkInFixed                  bool
	OffsetTop, TargetOffset, Bounds option.Value[float64]
	Target                          container.Ref
	GetCurrentAnchor                expr.Expression
	OnClick                         event.Binding[Click]
	ClickOptions                    ClickOptions
	OnChange                        event.Binding[string]
	Replace                         option.Value[bool]
	ClassNames                      semantic.ClassNames
	Styles                          semantic.Styles
	Style                           semantic.Style
	ResolveSemantic                 semantic.Resolver
}
