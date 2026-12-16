package form

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/schema/formstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"io"
)

type formStyle struct {
	Prefix, Hash, Key, Theme, RootPrefix, IconPrefix, VariablePrefix string
	Zero, Consumer                                                   bool
}

func prepareFormStyle(ctx context.Context, localPrefix string) (formStyle, error) {
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return formStyle{}, err
	}
	resolved, err := config.Current(ctx)
	if err != nil {
		return formStyle{}, err
	}
	prefix, err := config.Prefix(ctx, "form", localPrefix)
	if err != nil {
		return formStyle{}, err
	}
	theme, err := render.ThemeID(ctx)
	if err != nil {
		return formStyle{}, err
	}
	consumer, err := configuration.TokenConsumer(ctx, "Form")
	if err != nil {
		return formStyle{}, err
	}
	style := formStyle{Prefix: prefix, Hash: themestyle.HashClass(settings.CSSVar.Prefix, resolved.Effective.Hashed.Or(true), devwarning.Enabled(ctx)), Key: settings.CSSVar.Key, Theme: theme, RootPrefix: settings.PrefixCls, IconPrefix: settings.IconPrefixCls, VariablePrefix: settings.CSSVar.Prefix, Zero: resolved.Effective.ZeroRuntime.Or(false), Consumer: consumer}
	if !style.Zero && render.FragmentID(ctx) == "" {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return formStyle{}, err
		}
		if err = formstyles.Register(scope.RegisterSharedStyle, style.Prefix, style.Hash, style.VariablePrefix, style.RootPrefix, style.IconPrefix, theme, resolved.Token); err != nil {
			return formStyle{}, err
		}
	}
	return style, nil
}

func (style formStyle) fallback(ctx context.Context) error {
	if style.Zero || render.FragmentID(ctx) != "" {
		return nil
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return err
	}
	return scope.RegisterSharedStyle(formstyles.FallbackIDWithIcon(style.Prefix, style.Hash, style.VariablePrefix, style.RootPrefix, style.IconPrefix), formstyles.FallbackCSSWithIcon(style.Prefix, style.Hash, style.VariablePrefix, style.RootPrefix, style.IconPrefix))
}

// Styles loads the pinned Form/Item rules for static markup without Form state.
func Styles() templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		scope.Require("form-static")
		return nil
	})
}
