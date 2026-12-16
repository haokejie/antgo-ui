// Package app binds contextual Message, Notification and Modal services.
package app

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/components/message"
	"github.com/haokejie/antgo-ui/components/modal"
	"github.com/haokejie/antgo-ui/components/notification"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/appcontext"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
)

type Ref struct{ id string }

func NewRef(id string) Ref { return Ref{id: id} }
func (r Ref) ID() string   { return r.id }

type Instance struct {
	Message      message.Ref
	Notification notification.Ref
	Modal        modal.Ref
}

func (r Ref) Instance() Instance {
	if r.id == "" {
		return Instance{}
	}
	return Instance{Message: message.NewRef(r.id + "-message"), Notification: notification.NewRef(r.id + "-notification"), Modal: modal.NewRef(r.id + "-modal")}
}
func Current(ctx context.Context) (Instance, error) {
	frame, ok := appcontext.Current(ctx)
	if !ok {
		return Instance{}, fmt.Errorf("app: Current requires an enclosing App")
	}
	return Instance{Message: message.NewRef(frame.Message), Notification: notification.NewRef(frame.Notification), Modal: modal.NewRef(frame.Modal)}, nil
}

// Config fields merge with the nearest App one property at a time. Non-nil
// ClassNames/Styles replace the entire inherited dictionary, including {}.
// Undefined explicitly clears named native properties to JavaScript undefined.
type MessageConfig struct {
	Top, Stack, GetContainer  option.Value[any]
	Duration                  message.Duration
	PrefixCls, TransitionName option.Value[string]
	MaxCount                  option.Value[float64]
	PauseOnHover, RTL         option.Value[bool]
	ClassNames                semantic.ClassNames
	Styles                    semantic.Styles
	Undefined                 []string
}
type NotificationConfig struct {
	Top, Bottom, MaxCount           option.Value[float64]
	Duration                        notification.Duration
	PrefixCls                       option.Value[string]
	Placement                       option.Value[notification.Placement]
	GetContainer, Stack             option.Value[any]
	ShowProgress, PauseOnHover, RTL option.Value[bool]
	CloseIcon                       content.Node
	ClassNames                      semantic.ClassNames
	Styles                          semantic.Styles
	Undefined                       []string
}
type Props struct {
	ID, Class, RootClass, PrefixCls string
	Ref                             Ref
	Key                             key.Value
	// Component accepts a tag name or false; omission uses div. Ref identifies
	// the three services rather than a DOM ref, including transparent Apps.
	Component           any
	Style               semantic.Style
	Message             *MessageConfig
	Notification        *NotificationConfig
	MessageSources      []message.Args
	NotificationSources []notification.Args
	ModalSources        []modal.MethodProps
}
