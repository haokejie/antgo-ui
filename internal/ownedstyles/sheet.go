// Package ownedstyles registers scoped structural rules for components whose
// sheets are released when their last mounted owner is destroyed.
package ownedstyles

import (
	"context"
	"encoding/json"
	"io"
	"slices"
	"strings"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/structuralstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
)

// Sheet holds one immutable structural template. A component may use several
// independently owned sheets, for example Badge and Badge.Ribbon.
type Sheet struct {
	component, suffix, resource, source string
	root, icon                          bool
}

// New loads a rule from an embedded schema shared with the browser.
func New(component, suffix, resource string, data []byte, key string) Sheet {
	var rules map[string]json.RawMessage
	if err := json.Unmarshal(data, &rules); err != nil {
		panic(err)
	}
	var source string
	if err := json.Unmarshal(rules[key], &source); err != nil {
		panic(err)
	}
	return Sheet{
		component: component, suffix: suffix, resource: resource, source: source,
		root: strings.Contains(source, "__ROOT_PREFIX__"),
		icon: strings.Contains(source, "__ICON_PREFIX__"),
	}
}

// Prepare resolves the current namespace even in deferred and zero-runtime trees.
func (s Sheet) Prepare(ctx context.Context, prefix string) (string, error) {
	theme, err := config.Current(ctx)
	if err != nil {
		return "", err
	}
	scope, err := render.FromContext(ctx)
	if err != nil {
		return "", err
	}
	settings, err := config.CurrentConfig(ctx)
	if err != nil {
		return "", err
	}
	hash := themestyle.HashClass(settings.CSSVar.Prefix, theme.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
	if theme.Effective.ZeroRuntime.Or(false) || render.FragmentID(ctx) != "" || scope.StylesDeferred() {
		return hash, nil
	}
	return hash, s.register(scope, settings, prefix, hash)
}

func (s Sheet) register(scope *render.Scope, settings config.Resolved, prefix, hash string) error {
	root, icon := "", ""
	if s.root {
		root = settings.PrefixCls
	}
	if s.icon {
		icon = settings.IconPrefixCls
	}
	id := structuralstyles.IDWithIcon(s.component, prefix, hash, settings.CSSVar.Prefix, root, icon)
	css := structuralstyles.CSSWithIcon(s.source, prefix, hash, settings.CSSVar.Prefix, root, icon)
	return scope.RegisterSharedStyle(id, css)
}

// Styles loads the default static resource or emits fixed rules in the
// Provider's namespace. The caller selects custom component prefixes explicitly.
func (s Sheet) Styles(prefixes ...string) templ.Component {
	requests := slices.Clone(prefixes)
	if len(requests) == 0 {
		requests = []string{""}
	}
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		settings, err := config.CurrentConfig(ctx)
		if err != nil {
			return err
		}
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		for _, request := range requests {
			prefix, err := config.Prefix(ctx, s.suffix, request)
			if err != nil {
				return err
			}
			if prefix == "ant-"+s.suffix && settings.CSSVar.Prefix == "ant" && (!s.root || settings.PrefixCls == "ant") && (!s.icon || settings.IconPrefixCls == "anticon") {
				scope.Require(s.resource + "-static")
				continue
			}
			if err := s.register(scope, settings, prefix, ""); err != nil {
				return err
			}
		}
		return nil
	})
}
