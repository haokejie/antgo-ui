// Package slider 提供单值、范围与可编辑范围滑动条。
package slider

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/tooltip"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Orientation string

const (
	Horizontal Orientation = "horizontal"
	Vertical   Orientation = "vertical"
)

type RangeConfig struct {
	Editable, DraggableTrack bool
	MinCount, MaxCount       option.Value[float64]
}
type Mark struct {
	Value float64
	Label content.Node
	Style semantic.Style
}
type Change[T any] struct {
	Value T `json:"value"`
}
type TooltipConfig struct {
	tooltip.Props
	// Null关闭formatter及整个提示；未声明时显示原生数值文本。
	// 表达式Value是当前handle的数值，不执行Go函数。
	Formatter option.Value[expr.Expression]
}
type Props[T any] struct {
	// RenderMode selects where initial content is rendered. Omit it to inherit.
	RenderMode                      rendering.Mode
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Attrs                           templ.Attributes
	Events                          event.DOMEvents
	Value, DefaultValue             option.Value[T]
	Bind                            state.Binding[T]
	Min, Max                        option.Value[float64]
	// Step.Null仅按marks/min/max对齐，不将null改成默认步长。
	Step                                                                  option.Value[float64]
	Range                                                                 any
	Count                                                                 option.Value[float64]
	Disabled                                                              any
	DisabledWhen                                                          state.Condition
	HandleDisabledWhen                                                    []state.Condition
	AllowCross, Included, Keyboard, Track                                 option.Value[bool]
	Pushable                                                              any
	Reverse                                                               bool
	Orientation                                                           Orientation
	Vertical                                                              option.Value[bool]
	StartPoint                                                            option.Value[float64]
	Marks                                                                 []Mark
	Dots, AutoFocus                                                       bool
	TabIndex                                                              any
	AriaLabelForHandle, AriaLabelledByForHandle, AriaDescribedByForHandle any
	AriaRequired                                                          option.Value[bool]
	AriaValueTextFormatterForHandle                                       any
	Tooltip                                                               *TooltipConfig
	// 单值用Style，范围可用[]Style；旧dot函数只对有限dots预备样式。
	HandleStyle, TrackStyle                                   any
	RailStyle                                                 semantic.Style
	DotStyle, ActiveDotStyle                                  any
	Style                                                     semantic.Style
	ClassNames                                                semantic.ClassNames
	Styles                                                    semantic.Styles
	ResolveSemantic                                           semantic.Resolver
	OnBeforeChange, OnChange, OnAfterChange, OnChangeComplete event.Binding[Change[T]]
	OnFocus, OnBlur                                           event.Binding[event.DOMEvent]
}
type Ref struct{ id string }

func NewRef(id string) Ref        { return Ref{id} }
func (r Ref) ID() string          { return r.id }
func (r Ref) Focus() event.Action { return refAction{r, "component.focus"} }
func (r Ref) Blur() event.Action  { return refAction{r, "component.blur"} }

type refAction struct {
	ref  Ref
	kind string
}

func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.ref.id == "" {
		return nil, fmt.Errorf("slider: zero Ref")
	}
	return event.NewCommand[any](a.kind, a.ref.id, nil).JSON(ctx)
}
