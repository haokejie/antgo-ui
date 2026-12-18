package icons

import (
	"context"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"io"
	"strings"
)

// Icon supplies the shared built-in icon DOM and configuration. Custom content
// remains the caller's component; no global browser icon registry is required.
func Icon(name string, attrs templ.Attributes, content templ.Component) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if name != "question-circle" && name != "picture" && name != "download" && name != "paper-clip" && name != "caret-up" && name != "filter" && name != "swap-right" && name != "clock-circle" && name != "calendar" && name != "delete" && name != "rotate-left" && name != "rotate-right" && name != "zoom-in" && name != "zoom-out" && name != "swap" && name != "edit" && name != "copy" && name != "enter" && name != "caret-down" && name != "minus-square" && name != "plus-square" && name != "file" && name != "holder" && name != "folder-open" && name != "folder" && name != "minus" && name != "double-right" && name != "double-left" && name != "star" && name != "vertical-align-top" && name != "reload" && name != "file-text" && name != "up" && name != "down" && name != "eye" && name != "eye-invisible" && name != "search" && name != "plus" && name != "ellipsis" && name != "check" && name != "close" && name != "left" && name != "right" && name != "bars" && name != "loading" && name != "warning" && name != "info-circle" && name != "check-circle" && name != "exclamation-circle" && name != "close-circle" {
			return fmt.Errorf("icons: unknown built-in %q", name)
		}
		return Render(name, attrs, content, false).Render(ctx, w)
	})
}

// Render applies the shared icon prefix, accessibility and loading behavior.
func Render(name string, attrs templ.Attributes, content templ.Component, spin bool) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		settings, err := configuration.CurrentSettings(ctx)
		if err != nil {
			return err
		}
		copied := templ.Attributes{}
		for key, value := range attrs {
			copied[key] = value
		}
		if _, ok := copied["role"]; !ok {
			copied["role"] = "img"
		}
		if _, ok := copied["aria-label"]; !ok {
			copied["aria-label"] = name
		}
		class := settings.IconPrefixCls + " " + settings.IconPrefixCls + "-" + name
		if spin || name == "loading" {
			copied["data-antgo-icon-spin"] = true
			class += " " + settings.IconPrefixCls + "-spin"
		}
		if value, ok := copied["class"]; ok {
			text, ok := value.(string)
			if !ok {
				return fmt.Errorf("icons: invalid class")
			}
			class += " " + text
			delete(copied, "class")
		}
		return iconTemplate(name, strings.TrimSpace(class), copied, content).Render(ctx, w)
	})
}
