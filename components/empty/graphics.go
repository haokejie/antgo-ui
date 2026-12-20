package empty

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"io"
	"strings"
)

type graphic struct {
	Title, Theme, CSSVar string
	Simple               bool
	Colors               map[string]string
}

// DefaultImage and SimpleImage render the upstream SVG illustration. Use the
// PresentedImage factories to retain Empty's built-in identity and normal sizing.
func DefaultImage() templ.Component { return illustration(false) }
func SimpleImage() templ.Component  { return illustration(true) }
func illustration(simple bool) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		title, err := settings.Locale.Text("Empty", "description")
		if err != nil {
			return err
		}
		if title == "" {
			title = "Empty"
		}
		theme, err := render.ThemeID(ctx)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("empty")
		resolved, err := configuration.CurrentStyle(ctx)
		if err != nil {
			return err
		}
		raw, err := themeengine.EmptyColors(resolved.Token)
		if err != nil {
			return err
		}
		colors := map[string]string{}
		for _, key := range []string{"panel", "border", "detail", "shadow", "icon", "simpleBorder", "simpleShadow", "simpleContent"} {
			value, ok := raw[key].(string)
			if !ok {
				return fmt.Errorf("empty: invalid illustration color %s", key)
			}
			colors[key] = value
		}
		return graphicTemplate(graphic{Title: title, Theme: theme, CSSVar: strings.TrimSpace(settings.CSSVar.Key), Simple: simple, Colors: colors}).Render(ctx, w)
	})
}
