package compact

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
)

// SearchRoot is consumed by the immediate Compact, never by nested content.
// Keeping this internal preserves the public reserved-attribute validation.
type SearchRoot struct {
	InputID, Prefix, Size, Variant, State, Class string
	WithButton                                   bool
}
type searchRootKey struct{}

func WithSearchRoot(ctx context.Context, root SearchRoot) context.Context {
	return context.WithValue(ctx, searchRootKey{}, &root)
}
func ConsumeSearchRoot(ctx context.Context) (context.Context, *SearchRoot) {
	root, _ := ctx.Value(searchRootKey{}).(*SearchRoot)
	return context.WithValue(ctx, searchRootKey{}, (*SearchRoot)(nil)), root
}
func (root *SearchRoot) Attributes() templ.Attributes {
	if root == nil {
		return nil
	}
	return templ.Attributes{"data-antgo-search": "true", "data-antgo-search-owner": root.InputID + "-search", "data-antgo-search-state": root.State, "data-antgo-search-input": root.InputID, "data-antgo-search-prefix": root.Prefix, "data-antgo-search-size": root.Size, "data-antgo-search-variant": root.Variant, "data-antgo-search-with-button": fmt.Sprint(root.WithButton)}
}

type searchButtonKey struct{}

func WithSearchButton(ctx context.Context, owner string) context.Context {
	return context.WithValue(ctx, searchButtonKey{}, owner)
}
func ConsumeSearchButton(ctx context.Context) (context.Context, string) {
	owner, _ := ctx.Value(searchButtonKey{}).(string)
	return context.WithValue(ctx, searchButtonKey{}, ""), owner
}
func SearchPart(owner, part, fixed string) templ.Attributes {
	if owner == "" {
		return nil
	}
	return templ.Attributes{"data-antgo-search-part": part, "data-antgo-search-part-owner": owner, "data-antgo-search-fixed-class": fixed}
}
