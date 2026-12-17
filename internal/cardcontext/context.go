// Package cardcontext passes Card's change callback only to its own Tabs.
package cardcontext

import (
	"context"

	"github.com/haokejie/antgo-ui/internal/protocol"
)

type tabChangeKey struct{}

func WithTabChange(ctx context.Context, change *protocol.Binding) context.Context {
	return context.WithValue(ctx, tabChangeKey{}, change)
}

func TakeTabChange(ctx context.Context) (context.Context, *protocol.Binding) {
	change, _ := ctx.Value(tabChangeKey{}).(*protocol.Binding)
	if change == nil {
		return ctx, nil
	}
	return WithTabChange(ctx, nil), change
}
