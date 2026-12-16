// Package tooltipcontext carries logical UniqueProvider ownership independently
// of theme scopes, including through stateless Region replacement.
package tooltipcontext

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/anchorcontext"
	"github.com/haokejie/antgo-ui/internal/floatcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
)

type contextKey struct{}
type origin struct {
	group    string
	context  context.Context
	metadata *protocol.TooltipProviderContext
}

func With(ctx context.Context, group string) context.Context {
	return context.WithValue(ctx, contextKey{}, origin{group: group, context: ctx})
}

func WithProvider(ctx context.Context, group string, provider context.Context, metadata protocol.TooltipProviderContext) context.Context {
	metadata.FormVariant = variantcontext.Clone(metadata.FormVariant)
	metadata.FloatGroup = floatcontext.Clone(metadata.FloatGroup)
	metadata.Anchor = anchorcontext.Clone(metadata.Anchor)
	return context.WithValue(ctx, contextKey{}, origin{group: group, context: provider, metadata: &metadata})
}

func Current(ctx context.Context) string {
	v, _ := ctx.Value(contextKey{}).(origin)
	return v.group
}

func Provider(ctx context.Context) context.Context {
	v, ok := ctx.Value(contextKey{}).(origin)
	if ok && v.group != "" {
		return context.WithValue(v.context, contextKey{}, v)
	}
	return ctx
}

func Metadata(ctx context.Context) *protocol.TooltipProviderContext {
	v, _ := ctx.Value(contextKey{}).(origin)
	if v.metadata == nil {
		return nil
	}
	metadata := *v.metadata
	metadata.FormVariant = variantcontext.Clone(metadata.FormVariant)
	metadata.FloatGroup = floatcontext.Clone(metadata.FloatGroup)
	metadata.Anchor = anchorcontext.Clone(metadata.Anchor)
	return &metadata
}
