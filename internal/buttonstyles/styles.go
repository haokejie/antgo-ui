// Package buttonstyles composes the ordinary and conditional compact sheets.
package buttonstyles

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/schema/buttonstyles"
	"github.com/haokejie/antgo-ui/internal/schema/compactstyles"
)

func Prepare(ctx context.Context, prefix string, compact bool) (string, error) {
	hash, err := buttonstyles.Sheet.Prepare(ctx, prefix)
	if err == nil && compact {
		_, err = compactstyles.Sheet.Prepare(ctx, prefix)
	}
	return hash, err
}

func Styles(prefixes ...string) templ.Component {
	return templ.Join(buttonstyles.Sheet.Styles(prefixes...), compactstyles.Sheet.Styles(prefixes...))
}
