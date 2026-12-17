// Package carousel provides the pinned Slick slide, gesture and timer behavior.
package carousel

import (
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/element"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type Role string

const (
	PreClone  Role = "pre"
	Original  Role = "original"
	PostClone Role = "post"
)

type Slide struct {
	Key   key.Value
	Class string
	Style semantic.Style
	// Width is the physical slide width in pixels when VariableWidth is enabled.
	Width   option.Value[float64]
	Attrs   templ.Attributes
	Content templ.Component
	// ContentFor prepares one real instance for each physical Slick role.
	ContentFor func(role Role, index int) templ.Component
}
type Effect string

const (
	ScrollX Effect = "scrollx"
	Fade    Effect = "fade"
)

type DotPlacement string

const (
	Top    DotPlacement = "top"
	Bottom DotPlacement = "bottom"
	Start  DotPlacement = "start"
	End    DotPlacement = "end"
)

type DotsOptions struct{ Class string }
type AutoplayOptions struct{ DotDuration bool }
type LazyLoad string

const (
	LazyOnDemand    LazyLoad = "ondemand"
	LazyProgressive LazyLoad = "progressive"
)

// Breakpoint applies the specified overrides at viewport widths up to MaxWidth in pixels.
type Breakpoint struct {
	// Unslick shows the original children without a track or controls.
	// It is an alternative to all other overrides at this breakpoint.
	Unslick                      bool
	MaxWidth                     int
	SlidesToShow, SlidesToScroll option.Value[float64]
	Arrows, Dots, Infinite       option.Value[bool]
	CenterMode                   option.Value[bool]
	CenterPadding                string
}
type BeforeChange struct {
	Current float64 `json:"current"`
	Next    float64 `json:"next"`
}
type AfterChange struct {
	Current float64 `json:"current"`
}
type Swipe struct {
	Direction string `json:"direction"`
}
type Lifecycle struct{}
type AutoPlayType string

const (
	Update AutoPlayType = "update"
	Leave  AutoPlayType = "leave"
	Blur   AutoPlayType = "blur"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	Style                           semantic.Style
	Slides                          []Slide
	Effect                          Effect
	Fade                            option.Value[bool]
	DotPlacement                    DotPlacement
	BindDotPlacement                state.Binding[DotPlacement]
	DotPosition                     string
	Dots                            any
	// CustomPaging receives a zero-based index. Its native element must
	// forward the supplied attributes so clicks reach the Slick controller.
	CustomPaging func(index int) element.Renderer
	// AppendDots wraps the prepared list items. Forward attributes on one
	// native root and place the supplied items together in a single parent.
	AppendDots element.Renderer
	Arrows     bool
	// Custom arrows accept content.Node, templ.Component or element.Renderer.
	PrevArrow, NextArrow any
	// Rows and SlidesPerRow group the original children into physical slides.
	Rows, SlidesPerRow                                                                                                                                                                                   option.Value[int]
	Autoplay                                                                                                                                                                                             any
	AutoplaySpeed, Speed                                                                                                                                                                                 option.Value[float64]
	Vertical, RTL, Draggable, WaitForAnimate, Infinite, Accessibility, AdaptiveHeight, Swipe, TouchMove, PauseOnHover, PauseOnFocus, PauseOnDotsHover, FocusOnSelect, SwipeToSlide, UseCSS, UseTransform option.Value[bool]
	InitialSlide                                                                                                                                                                                         option.Value[int]
	SlidesToShow, SlidesToScroll, TouchThreshold, EdgeFriction                                                                                                                                           option.Value[float64]
	CSSEase, Easing                                                                                                                                                                                      string
	OnBeforeChange                                                                                                                                                                                       event.Binding[BeforeChange]
	OnAfterChange                                                                                                                                                                                        event.Binding[AfterChange]
	// OnSwipe reports Slick's swipeEvent at gesture start. OnSwipeEnd only
	// fires after the release exceeds Slick's swipe threshold.
	OnSwipe, OnSwipeEnd, OnEdge event.Binding[Swipe]
	OnLazyLoad                  event.Binding[[]float64]
	OnLazyLoadError             event.Binding[Lifecycle]
	OnInit, OnReInit            event.Binding[Lifecycle]
	Events                      event.DOMEvents
	Responsive                  []Breakpoint
	CenterMode, VariableWidth   option.Value[bool]
	CenterPadding               string
	LazyLoad                    LazyLoad
	AsNavFor                    Ref
}
