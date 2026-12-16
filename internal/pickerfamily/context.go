// Package pickerfamily gives TimePicker the shared DatePicker implementation.
package pickerfamily

import (
	"context"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/event"
)

type Select struct {
	Value date.Value `json:"value"`
}

type Frame struct {
	OnSelect      event.Binding[Select]
	Time          any
	SemanticProps func(any) any
}
type contextKey struct{}

func With(ctx context.Context, frame Frame) context.Context {
	return context.WithValue(ctx, contextKey{}, &frame)
}
func Consume(ctx context.Context) (context.Context, *Frame) {
	frame, _ := ctx.Value(contextKey{}).(*Frame)
	return context.WithValue(ctx, contextKey{}, (*Frame)(nil)), frame
}
