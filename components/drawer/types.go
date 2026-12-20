// Package drawer 提供四向滑出的面板与独立的受控打开状态。
package drawer

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"

	"github.com/a-h/templ"
)

type Placement string

const (
	Left   Placement = "left"
	Right  Placement = "right"
	Top    Placement = "top"
	Bottom Placement = "bottom"
)

type MaskConfig = config.DrawerMaskConfig
type ClosableConfig = config.DrawerClosableConfig
type FocusableConfig = config.DrawerFocusableConfig
type PushConfig struct{ Distance any }
type ResizeConfig struct {
	OnResize, OnResizeStart, OnResizeEnd event.Binding[float64]
}
type RenderInfo struct{ Origin content.Node }
type Renderer func(RenderInfo) content.Node
type Close = event.DOMEvent

type Props struct {
	// RenderMode controls the initial open panel. Closed content stays inert.
	RenderMode                       rendering.Mode
	ID, Class, RootClass, PrefixCls  string
	Ref                              Ref
	Key                              key.Value
	Attrs                            templ.Attributes
	Events                           event.DOMEvents
	Open                             option.Value[bool]
	Bind                             state.Binding[bool]
	Placement                        Placement
	Size, DefaultSize, Width, Height any
	MaxSize, ZIndex                  option.Value[float64]
	Title, Footer, Extra, CloseIcon  content.Node
	Loading, ForceRender             bool
	DestroyOnHidden, DestroyOnClose  option.Value[bool]
	Mask                             any
	MaskClosable                     option.Value[bool]
	Closable                         any
	Focusable                        *FocusableConfig
	AutoFocus, Keyboard              option.Value[bool]
	Push                             any
	// GetContainer接受false、CSS selector、container.Ref；未指定时继承Provider。
	GetContainer                                                                     any
	Resizable                                                                        any
	DrawerRender                                                                     Renderer
	OnClose                                                                          event.Binding[Close]
	AfterOpenChange                                                                  event.Binding[bool]
	ClassNames                                                                       semantic.ClassNames
	Styles                                                                           semantic.Styles
	Style, RootStyle                                                                 semantic.Style
	HeaderStyle, BodyStyle, FooterStyle, ContentWrapperStyle, MaskStyle, DrawerStyle semantic.Style
	ResolveSemantic                                                                  semantic.Resolver
}
type Ref struct{ id string }

func NewRef(id string) Ref        { return Ref{id: id} }
func (r Ref) ID() string          { return r.id }
func (r Ref) Focus() event.Action { return refAction{r, "component.focus"} }
func (r Ref) Blur() event.Action  { return refAction{r, "component.blur"} }

type refAction struct {
	ref  Ref
	kind string
}

func (a refAction) JSON(ctx context.Context) (json.RawMessage, error) {
	if a.ref.id == "" {
		return nil, fmt.Errorf("drawer: zero Ref")
	}
	return event.NewCommand[any](a.kind, a.ref.id, nil).JSON(ctx)
}

type contentContext struct{ Owner, Role string }
type roleKey struct{}

// ContentRole标识标题、正文、页脚等真实内容位置。
func ContentRole(ctx context.Context) (owner, role string, ok bool) {
	v, ok := ctx.Value(roleKey{}).(contentContext)
	return v.Owner, v.Role, ok
}
