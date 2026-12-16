package control

import "context"

type listPagerKey struct{}

// WithListPager identifies the Pagination instance that owns a List page.
// Descendant controls with their own identity keep standalone semantics.
func WithListPager(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, listPagerKey{}, id)
}

func IsListPager(ctx context.Context, id string) bool {
	owner, ok := ctx.Value(listPagerKey{}).(string)
	return ok && id != "" && owner == id
}
