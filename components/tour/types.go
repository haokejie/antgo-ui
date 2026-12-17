// Package tour provides target-aware guided steps with finite Go panel content.
package tour

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Type string

const (
	Default Type = "default"
	Primary Type = "primary"
)

type Target struct{ ID string }
type ArrowOptions struct{ PointAtCenter bool }
type MaskOptions struct {
	Color string
	Style semantic.Style
}
type GapOptions struct {
	BindRadius, BindOffsetX, BindOffsetY state.Binding[float64]
	Offset                               any
	Radius                               option.Value[float64]
}
type ScrollOptions struct{ Block, Inline, Behavior string }
type ClosableOptions struct {
	CloseIcon content.Node
	Attrs     templ.Attributes
}
type ButtonOptions struct {
	Props    button.Props
	Children content.Node
}
type Change struct {
	Current int `json:"current"`
}
type Close struct {
	Current int `json:"current"`
}
type Finish struct{}
type StepEvent struct{}
type ActionInfo struct{ Current, Total int }
type Role struct {
	Owner string
	Step  int
	Part  string
}
type roleKey struct{}

func ContentRole(ctx context.Context) Role { r, _ := ctx.Value(roleKey{}).(Role); return r }

type Step struct {
	Key                                   key.Value
	Target                                Target
	Title, Description, Cover             content.Node
	Type                                  Type
	Placement                             string
	Arrow, Mask, Closable, ScrollIntoView any
	CloseIcon                             content.Node
	Class                                 string
	Style                                 semantic.Style
	ClassNames                            semantic.ClassNames
	Styles                                semantic.Styles
	PrevButton, NextButton                ButtonOptions
	OnClose, OnPrev, OnNext, OnFinish     event.Binding[StepEvent]
}
type Props struct {
	ID, PrefixCls, RootClass, Class                       string
	Key                                                   key.Value
	Style                                                 semantic.Style
	Open, DefaultOpen                                     option.Value[bool]
	BindOpen                                              state.Binding[bool]
	Current, DefaultCurrent                               option.Value[int]
	BindCurrent                                           state.Binding[int]
	Steps                                                 []Step
	Keyboard                                              option.Value[bool]
	Type                                                  Type
	Placement                                             string
	Arrow, Mask, Closable, ScrollIntoView, PopupContainer any
	CloseIcon                                             content.Node
	Gap                                                   GapOptions
	DisabledInteraction                                   bool
	ZIndex                                                option.Value[float64]
	ClassNames                                            semantic.ClassNames
	Styles                                                semantic.Styles
	ResolveSemantic                                       semantic.Resolver
	IndicatorsRender                                      func(current, total int) content.Node
	ActionsRender                                         func(origin templ.Component, info ActionInfo) templ.Component
	OnChange                                              event.Binding[Change]
	OnClose                                               event.Binding[Close]
	OnFinish                                              event.Binding[Finish]
}
