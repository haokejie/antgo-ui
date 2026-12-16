package render

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"io"
)

type forwardedIdentityKey struct{}
type forwardedIdentity struct {
	id       string
	consumed bool
}

// ForwardIdentity lets one managed root consume its parent's reserved slot ID.
func ForwardIdentity(id string, component templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		scope, err := FromContext(ctx)
		if err != nil {
			return err
		}
		if _, ok := scope.ids[id]; !ok {
			return fmt.Errorf("antgo: unreserved forwarded identity %q", id)
		}
		return component.Render(context.WithValue(ctx, forwardedIdentityKey{}, &forwardedIdentity{id: id}), w)
	})
}
