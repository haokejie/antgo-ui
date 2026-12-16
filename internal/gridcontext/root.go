package gridcontext

import (
	"context"
	"maps"

	"github.com/a-h/templ"
)

type rootAttributesKey struct{}

// WithRootAttributes forwards library-owned part markers to one real Row/Col.
// The Grid consumes the frame before rendering any children.
func WithRootAttributes(ctx context.Context, attrs templ.Attributes) context.Context {
	return context.WithValue(ctx, rootAttributesKey{}, maps.Clone(attrs))
}

func ConsumeRootAttributes(ctx context.Context) (context.Context, templ.Attributes) {
	attrs, _ := ctx.Value(rootAttributesKey{}).(templ.Attributes)
	return context.WithValue(ctx, rootAttributesKey{}, templ.Attributes(nil)), maps.Clone(attrs)
}
