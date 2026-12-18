// Package icons renders Ant Design icons as inline SVG. Call a named function
// such as SmileOutlined() to include only the icons used by your application.
package icons

import (
	"context"
	"crypto/sha256"
	"fmt"
	"html"
	"io"
	"maps"
	"math"
	"regexp"
	"slices"
	"strings"

	"github.com/haokejie/antgo-ui/element"
	base "github.com/haokejie/antgo-ui/internal/icons"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/internal/themecss"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/semantic"

	"github.com/a-h/templ"
)

// Props is optional. Size is in pixels, Rotate is in degrees, and Style takes
// precedence over Size and Color. TwoToneColor is the primary fill for TwoTone
// variants. Without SecondaryColor the light fill is derived from the primary.
type Props struct {
	Class          string
	Size           float64
	Color          string
	Spin           bool
	Rotate         float64
	TwoToneColor   string
	SecondaryColor string
	Style          semantic.Style
	Attrs          templ.Attributes
	delegated      templ.Attributes
}

// Component is the constructor of a named icon.
type Component func(...Props) templ.Component

// New selects an icon by its exact Go name. Dynamic lookup links the full set.
func New(name string, options ...Props) templ.Component {
	fn, ok := Lookup(name)
	if !ok {
		return invalid("unknown name %q", name)
	}
	return fn(options...)
}

// Renderer adapts a named icon for an element.Renderer slot. The owning
// component supplies the wrapper's native attributes, including event metadata.
func Renderer(icon Component, options ...Props) element.Renderer {
	return func(attrs templ.Attributes, _ templ.Component) templ.Component {
		if icon == nil || len(options) > 1 {
			return invalid("Renderer expects an icon and at most one Props")
		}
		p := Props{}
		if len(options) == 1 {
			p = options[0]
		}
		p.delegated = attrs
		return icon(p)
	}
}

// Custom wraps a caller-supplied SVG component with the standard icon span.
func Custom(svg templ.Component, options ...Props) templ.Component {
	if svg == nil {
		return invalid("Custom requires an SVG component")
	}
	return wrap("custom", svg, options)
}

var symbolID = regexp.MustCompile(`^[a-zA-Z_][a-zA-Z0-9_.:-]*$`)

// Symbol references a local SVG symbol by ID, with no external script or URL.
func Symbol(id string, options ...Props) templ.Component {
	if !symbolID.MatchString(id) {
		return invalid("invalid local symbol ID %q", id)
	}
	return wrap(id, templ.Raw(`<svg width="1em" height="1em" focusable="false" fill="currentColor" aria-hidden="true"><use href="#`+id+`"></use></svg>`), options)
}

func invalid(message string, args ...any) templ.Component {
	return templ.ComponentFunc(func(context.Context, io.Writer) error { return fmt.Errorf("icons: "+message, args...) })
}

func builtin(name string, options []Props) templ.Component {
	attrs := templ.Attributes{"data-icon": name}
	if name == "loading" {
		attrs = nil
	}
	return wrap(name, base.Glyph(name, attrs), options)
}

// The generator validates all tags and attributes. Only the two escaped fill
// values can vary at render time.
func glyph(name, markup string, twoTone bool, options []Props) templ.Component {
	if twoTone {
		primary, secondary := "#1677ff", "#e6f4ff"
		if len(options) == 1 {
			p := options[0]
			if p.TwoToneColor != "" {
				primary = p.TwoToneColor
				secondary = p.SecondaryColor
				if secondary == "" {
					var err error
					secondary, err = themeengine.IconSecondary(primary)
					if err != nil {
						return invalid("palette: %w", err)
					}
				}
			} else if p.SecondaryColor != "" {
				return invalid("SecondaryColor requires TwoToneColor")
			}
		}
		markup = strings.NewReplacer("__PRIMARY__", html.EscapeString(primary), "__SECONDARY__", html.EscapeString(secondary)).Replace(markup)
	}
	return wrap(name, templ.Raw(markup), options)
}

func wrap(name string, svg templ.Component, options []Props) templ.Component {
	if len(options) == 0 {
		return base.Render(name, nil, svg, false)
	}
	if len(options) != 1 {
		return invalid("expected at most one Props")
	}
	p := options[0]
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if err := render.Attributes(p.Attrs, "class", "style"); err != nil {
			return err
		}
		attrs := templ.Attributes{}
		maps.Copy(attrs, p.Attrs)
		maps.Copy(attrs, p.delegated)
		if p.Class != "" {
			class, ok := attrs["class"].(string)
			if !ok && attrs["class"] != nil {
				return fmt.Errorf("icons: invalid class")
			}
			attrs["class"] = strings.TrimSpace(class + " " + p.Class)
		}
		attrs, err := render.NativeAttributes(attrs)
		if err != nil {
			return err
		}
		if err := p.style(ctx, attrs); err != nil {
			return err
		}
		return base.Render(name, attrs, svg, p.Spin).Render(ctx, w)
	})
}

func (p Props) style(ctx context.Context, attrs templ.Attributes) error {
	if p.Size == 0 && p.Color == "" && p.Rotate == 0 && len(p.Style) == 0 {
		return nil
	}
	if p.Size < 0 || math.IsInf(p.Size, 0) || math.IsNaN(p.Size) || math.IsInf(p.Rotate, 0) || math.IsNaN(p.Rotate) {
		return fmt.Errorf("icons: invalid size or rotation")
	}
	style := semantic.Style{}
	if p.Size != 0 {
		style["font-size"] = fmt.Sprintf("%gpx", p.Size)
	}
	if p.Color != "" {
		style["color"] = p.Color
	}
	maps.Copy(style, p.Style)
	var css strings.Builder
	for _, key := range slices.Sorted(maps.Keys(style)) {
		if err := semanticstyles.ValidateProperty(key); err != nil {
			return err
		}
		value, err := themecss.Value(style[key])
		if err != nil {
			return err
		}
		fmt.Fprintf(&css, "%s:%s;", key, value)
	}
	// The wrapper spins independently of the fixed rotation on its SVG.
	digest := sha256.Sum256(fmt.Appendf(nil, "%s|%g", css.String(), p.Rotate))
	id := fmt.Sprintf("antgo-icon-%x", digest[:12])
	selector := `[data-antgo-icon-style="` + id + `"]`
	rule := selector + "{" + css.String() + "}"
	if p.Rotate != 0 {
		rule += fmt.Sprintf("%s>svg{transform:rotate(%gdeg)}", selector, p.Rotate)
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	attrs["data-antgo-icon-style"] = id
	return scope.RegisterSharedStyle(id, rule)
}
