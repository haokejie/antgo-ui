// Package statistic displays formatted values and elapsed or remaining time.
package statistic

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/value"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

// Formatter runs during the Go render. Use a Region to supply a new value.
type Formatter func(any) content.Node

// ValueRender wraps the real value node without executing it in advance.
type ValueRender func(content.Node) content.Node

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	// Value accepts a string, a Go number, or a string/number value.Value.
	// Omitted and undefined values use the native default of zero.
	Value                 any
	Title, Prefix, Suffix content.Node
	Loading               bool
	Precision             option.Value[float64]
	DecimalSeparator      option.Value[string]
	GroupSeparator        option.Value[string]
	// Formatter accepts Formatter, false, "number", or "countdown". As in the
	// pinned implementation, only the function form overrides formatting.
	Formatter   any
	ValueRender ValueRender
	// ValueStyle is deprecated; Styles["content"] takes precedence.
	ValueStyle      semantic.Style
	ClassNames      semantic.ClassNames
	Styles          semantic.Styles
	Style           semantic.Style
	ResolveSemantic semantic.Resolver
}

type TimerType string

const (
	CountDown TimerType = "countdown"
	CountUp   TimerType = "countup"
)

type TimerProps struct {
	Props
	Type     TimerType
	Format   option.Value[string]
	OnChange event.Binding[float64]
	// OnChangeValue is the lossless form for an invalid/omitted date's NaN.
	// It is exclusive with OnChange.
	OnChangeValue event.Binding[value.Value]
	OnFinish      event.Binding[struct{}]
}

type CountdownProps struct {
	Props
	Format        option.Value[string]
	OnChange      event.Binding[float64]
	OnChangeValue event.Binding[value.Value]
	OnFinish      event.Binding[struct{}]
}
