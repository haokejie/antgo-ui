// Package appcontext carries App instance identities and inherited options.
package appcontext

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/computed"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"strings"
)

type Frame struct {
	ID, Message, Notification, Modal  string
	MessageConfig, NotificationConfig json.RawMessage
}
type contextKey struct{}

func Clone(frame *Frame) *Frame {
	if frame == nil {
		return nil
	}
	next := *frame
	next.MessageConfig = bytes.Clone(frame.MessageConfig)
	next.NotificationConfig = bytes.Clone(frame.NotificationConfig)
	return &next
}
func Current(ctx context.Context) (*Frame, bool) {
	frame, _ := ctx.Value(contextKey{}).(*Frame)
	return Clone(frame), frame != nil
}
func Clear(ctx context.Context) context.Context {
	return context.WithValue(ctx, contextKey{}, (*Frame)(nil))
}
func With(ctx context.Context, frame Frame) (context.Context, error) {
	if err := Validate(&frame); err != nil {
		return ctx, err
	}
	return context.WithValue(ctx, contextKey{}, Clone(&frame)), nil
}
func Wire(frame *Frame) (*protocol.AppContext, error) {
	if frame == nil {
		return nil, nil
	}
	if frame.ID == "" || strings.IndexFunc(frame.ID, func(r rune) bool { return r <= 0x20 || r >= 0x7f && r <= 0x9f }) >= 0 || len(frame.ID) > 512 || frame.Message != frame.ID+"-message" || frame.Notification != frame.ID+"-notification" || frame.Modal != frame.ID+"-modal" {
		return nil, fmt.Errorf("app: invalid instance identities")
	}
	message, err := computed.Decode(frame.MessageConfig)
	if err != nil {
		return nil, err
	}
	notification, err := computed.Decode(frame.NotificationConfig)
	if err != nil {
		return nil, err
	}
	if message.Kind != "object" || message.Object == nil || notification.Kind != "object" || notification.Object == nil {
		return nil, fmt.Errorf("app: inherited options require objects")
	}
	for _, entry := range []struct {
		config protocol.ComputedValue
		fields string
	}{
		{message, "top,duration,prefixCls,transitionName,maxCount,pauseOnHover,rtl,getContainer,stack,classNames,styles"},
		{notification, "top,bottom,maxCount,placement,duration,prefixCls,showProgress,pauseOnHover,rtl,getContainer,stack,closeIcon,classNames,styles"},
	} {
		allowed := "," + entry.fields + ","
		for name := range entry.config.Object.Fields {
			if !strings.Contains(allowed, ","+name+",") {
				return nil, fmt.Errorf("app: unsupported inherited option %q", name)
			}
		}
	}
	return &protocol.AppContext{Id: frame.ID, Message: frame.Message, Notification: frame.Notification, Modal: frame.Modal, MessageConfig: message, NotificationConfig: notification}, nil
}
func Validate(frame *Frame) error { _, err := Wire(frame); return err }
func FromWire(wire *protocol.AppContext) (*Frame, error) {
	if wire == nil {
		return nil, nil
	}
	message, err := protocol.Marshal("ComputedValue", wire.MessageConfig)
	if err != nil {
		return nil, err
	}
	notification, err := protocol.Marshal("ComputedValue", wire.NotificationConfig)
	if err != nil {
		return nil, err
	}
	frame := &Frame{ID: wire.Id, Message: wire.Message, Notification: wire.Notification, Modal: wire.Modal, MessageConfig: message, NotificationConfig: notification}
	return frame, Validate(frame)
}
func Restore(ctx context.Context, wire *protocol.AppContext) (context.Context, error) {
	frame, err := FromWire(wire)
	if err != nil {
		return ctx, err
	}
	if frame == nil {
		return Clear(ctx), nil
	}
	return With(ctx, *frame)
}
func Marker(frame Frame) (string, error) {
	wire, err := Wire(&frame)
	if err != nil {
		return "", err
	}
	raw, err := protocol.Marshal("AppContext", wire)
	return string(raw), err
}
