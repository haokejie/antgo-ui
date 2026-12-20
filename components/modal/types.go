// Package modal 提供受控 Modal、真实 Go 内容和原生 Button 页脚。
package modal

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/button"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

type MaskConfig = config.ModalMaskConfig
type ClosableConfig = config.ModalClosableConfig
type FocusableConfig = config.ModalFocusableConfig
type MousePosition struct{ X, Y float64 }
type RenderInfo struct{ Origin content.Node }
type FooterRenderInfo struct {
	Origin           content.Node
	OkBtn, CancelBtn func() templ.Component
}
type Props struct {
	// RenderMode controls the initial open panel. Closed content stays inert.
	RenderMode                                         rendering.Mode
	ID, Class, RootClass, WrapClass, PrefixCls         string
	Ref                                                Ref
	Key                                                key.Value
	Attrs, BodyAttrs, WrapAttrs, MaskAttrs             templ.Attributes
	Events                                             event.DOMEvents
	Open                                               option.Value[bool]
	Bind                                               state.Binding[bool]
	Title, Body, Footer, OkText, CancelText, CloseIcon content.Node
	FooterRender                                       func(FooterRenderInfo) content.Node
	ModalRender                                        func(RenderInfo) content.Node
	OkType                                             button.Type
	OkButtonProps, CancelButtonProps                   *button.Props
	// OkButtonLoading preserves explicit false overriding confirmLoading.
	OkButtonLoading, CancelButtonLoading                       *button.LoadingConfig
	ConfirmLoading, Loading, ForceRender                       bool
	Centered                                                   option.Value[bool]
	DestroyOnHidden, DestroyOnClose                            option.Value[bool]
	Width, Height                                              any
	MousePosition                                              *MousePosition
	ZIndex                                                     option.Value[float64]
	Mask, Closable, GetContainer                               any
	MaskClosable, Keyboard, ScrollLock, FocusTriggerAfterClose option.Value[bool]
	Focusable                                                  *FocusableConfig
	TransitionName, MaskTransitionName                         option.Value[string]
	OnOk, OnCancel                                             event.Binding[event.DOMEvent]
	AfterClose                                                 event.Binding[struct{}]
	AfterOpenChange                                            event.Binding[bool]
	ClassNames                                                 semantic.ClassNames
	Styles                                                     semantic.Styles
	Style, RootStyle, BodyStyle, MaskStyle, WrapStyle          semantic.Style
	ResolveSemantic                                            semantic.Resolver
	methodParent                                               *methodParentWire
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
		return nil, fmt.Errorf("modal: zero Ref")
	}
	return event.NewCommand[any](a.kind, a.ref.id, nil).JSON(ctx)
}

type roleKey struct{}
type contentContext struct{ Owner, Role string }

func ContentRole(ctx context.Context) (owner, role string, ok bool) {
	v, ok := ctx.Value(roleKey{}).(contentContext)
	return v.Owner, v.Role, ok
}
