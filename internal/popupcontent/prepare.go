// Package popupcontent prepares finite popup wrappers for suggestion controls.
package popupcontent

import (
	"bytes"
	"context"
	"fmt"
	"io"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/control"
	"github.com/haokejie/antgo-ui/internal/render"
)

// Info exposes one real candidate list. A renderer may include Origin once,
// or omit it to supply entirely custom popup content.
type Info struct {
	Owner  string
	Origin templ.Component
}

type Renderer = func(context.Context, Info) (templ.Component, error)

// Prepare renders in the caller's configuration without inheriting field
// ownership. Only mounted popup children activate their deferred styles.
func Prepare(ctx context.Context, scope *render.Scope, owner string, origin templ.Component, renderer Renderer) (templ.Component, string, error) {
	ctx = templ.ClearChildren(control.WithoutField(ctx))
	done := scope.DeferStyles()
	defer done()
	used := false
	body := origin
	if renderer != nil {
		once := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			if used {
				return fmt.Errorf("popup: PopupRender Origin may only render once")
			}
			used = true
			return origin.Render(ctx, w)
		})
		var err error
		body, err = renderer(ctx, Info{Owner: owner, Origin: once})
		if err != nil {
			return nil, "", err
		}
		if body == nil {
			body = templ.NopComponent
		}
	}
	var out bytes.Buffer
	if err := body.Render(ctx, &out); err != nil {
		return nil, "", err
	}
	kind := ""
	if renderer != nil {
		kind = "replace"
		if used {
			kind = "wrap"
		}
	}
	return templ.Raw(out.String()), kind, nil
}
