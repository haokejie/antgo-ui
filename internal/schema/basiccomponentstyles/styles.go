// Package basiccomponentstyles shares Flex, Empty and Skeleton structural rules.
package basiccomponentstyles

import (
	"context"
	"embed"
	"encoding/json"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/structuralstyles"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"io"

	"github.com/a-h/templ"
)

//go:embed *.json
var sources embed.FS

var rules = func() map[string]string {
	result := make(map[string]string, 3)
	for _, name := range []string{"flex", "empty", "skeleton"} {
		data, err := sources.ReadFile(name + ".json")
		if err != nil {
			panic(err)
		}
		var rule struct{ Component string }
		if err := json.Unmarshal(data, &rule); err != nil {
			panic(err)
		}
		result[name] = rule.Component
	}
	return result
}()

func Prepare(ctx context.Context, scope *render.Scope, component, prefix, variables string) (string, error) {
	hash, publish, err := PrepareDeferred(ctx, scope, component, prefix, variables)
	if err != nil {
		return "", err
	}
	return hash, publish()
}

// PrepareDeferred lets a component register its hook after rendering its children.
func PrepareDeferred(ctx context.Context, scope *render.Scope, component, prefix, variables string) (string, func() error, error) {
	theme, err := config.Current(ctx)
	if err != nil {
		return "", nil, err
	}
	hash := themestyle.HashClass(variables, theme.Effective.Hashed.Or(true), devwarning.Enabled(ctx))
	if theme.Effective.ZeroRuntime.Or(false) || render.FragmentID(ctx) != "" || scope.StylesDeferred() {
		return hash, func() error { return nil }, nil
	}
	return hash, func() error { return register(scope, component, prefix, hash, variables) }, nil
}

func register(scope *render.Scope, component, prefix, hash, variables string) error {
	id := structuralstyles.ID(component, prefix, hash, variables)
	return scope.RegisterSharedStyle(id, structuralstyles.CSS(rules[component], prefix, hash, variables))
}

// Styles loads the default compiled stylesheet or pre-registers fixed custom prefixes.
func Styles(component string, prefixes ...string) templ.Component {
	return templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		scope, err := render.FromContext(ctx)
		if err != nil {
			return err
		}
		if len(prefixes) == 0 {
			scope.Require(component + "-static")
		}
		for _, requested := range prefixes {
			prefix, err := config.Prefix(ctx, component, requested)
			if err != nil {
				return err
			}
			if prefix == "ant-"+component {
				scope.Require(component + "-static")
				continue
			}
			if err := register(scope, component, prefix, "", "ant"); err != nil {
				return err
			}
		}
		return nil
	})
}
