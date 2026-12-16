package control

import (
	"context"
	"github.com/a-h/templ"
)

// Status is a render-time bridge, independent of named value ownership. Input
// consumes it; custom feedback content clears it to prevent recursion.
type Status struct {
	ID, Form, Initial, IconInitial string
	HasFeedback                    bool
	FeedbackProxy                  string
	RenderFeedback                 func(context.Context) templ.Component
}
type statusKey struct{}
type formItemInputKey struct{}

func WithStatus(ctx context.Context, value *Status) context.Context {
	ctx = context.WithValue(ctx, formItemInputKey{}, (*bool)(nil))
	return context.WithValue(ctx, statusKey{}, value)
}
func CurrentStatus(ctx context.Context) *Status {
	value, _ := ctx.Value(statusKey{}).(*Status)
	return value
}
func WithoutStatus(ctx context.Context) context.Context { return WithStatus(ctx, nil) }

// WithFormItemInput changes the input-layout flag while retaining validation
// status and feedback. A nested Form.Item supplies a new Status and resets it.
func WithFormItemInput(ctx context.Context, value bool) context.Context {
	return context.WithValue(ctx, formItemInputKey{}, &value)
}
func IsFormItemInput(ctx context.Context) bool {
	if value, _ := ctx.Value(formItemInputKey{}).(*bool); value != nil {
		return *value
	}
	return CurrentStatus(ctx) != nil
}
