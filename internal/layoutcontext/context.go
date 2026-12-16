// Package layoutcontext carries the two independent native Layout contexts.
package layoutcontext

import (
	"context"
	"fmt"
	"github.com/haokejie/antgo-ui/internal/protocol"
)

type layoutKey struct{}
type siderKey struct{}

func WithLayout(ctx context.Context, value *protocol.LayoutOwner) context.Context {
	if value != nil {
		copy := *value
		value = &copy
	}
	return context.WithValue(ctx, layoutKey{}, value)
}
func WithSider(ctx context.Context, value *protocol.SiderOwner) context.Context {
	if value != nil {
		copy := *value
		value = &copy
	}
	return context.WithValue(ctx, siderKey{}, value)
}
func Layout(ctx context.Context) *protocol.LayoutOwner {
	value, _ := ctx.Value(layoutKey{}).(*protocol.LayoutOwner)
	if value == nil {
		return nil
	}
	copy := *value
	return &copy
}
func Sider(ctx context.Context) *protocol.SiderOwner {
	value, _ := ctx.Value(siderKey{}).(*protocol.SiderOwner)
	if value == nil {
		return nil
	}
	copy := *value
	return &copy
}
func Validate(layout *protocol.LayoutOwner, sider *protocol.SiderOwner) error {
	if layout != nil && layout.Owner == "" {
		return fmt.Errorf("layout: missing Layout owner")
	}
	if sider != nil && sider.Owner == "" {
		return fmt.Errorf("layout: missing Sider owner")
	}
	return nil
}
