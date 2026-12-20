package configuration

import (
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"strings"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/theme"
)

// TokenBindings connects global theme tokens to state.Bind or state.Field.
// Bound values own their token for the lifetime of the Provider.
type TokenBindings map[string]interface {
	ScalarSource(context.Context) (json.RawMessage, any, error)
}

// BindTheme materializes the same scalar values for SSR and the browser.
// Keep the descriptors outside ThemeSpec so theme computations remain pure.
func BindTheme(ctx context.Context, config theme.Config, bindings TokenBindings) (theme.Config, map[string]protocol.ValueBinding, error) {
	if len(bindings) == 0 {
		return config, nil, nil
	}
	config.Token = maps.Clone(config.Token)
	if config.Token == nil {
		config.Token = theme.Token{}
	}
	sources := make(map[string]protocol.ValueBinding, len(bindings))
	for name, binding := range bindings {
		if _, exists := config.Token[name]; exists || binding == nil {
			return config, nil, fmt.Errorf("config: token %q requires one source", name)
		}
		raw, value, err := binding.ScalarSource(ctx)
		if err != nil {
			return config, nil, fmt.Errorf("config: binding %q: %w", name, err)
		}
		source, err := protocol.Decode[protocol.ValueBinding]("ValueBinding", raw)
		if err != nil {
			return config, nil, err
		}
		sources[name] = source
		config.Token[name] = value
	}
	return config, sources, nil
}

func (m *Manager) BindTokens(id string, bindings map[string]protocol.ValueBinding) error {
	if len(bindings) == 0 {
		return nil
	}
	r := m.records[id]
	if err := validateLiveAlgorithms(r.result.Effective); err != nil {
		return err
	}
	r.live = true
	r.wire.Bindings = bindings
	m.records[id] = r
	return nil
}

func validateLiveAlgorithms(effective theme.Config) error {
	for _, name := range effective.Algorithm {
		if strings.HasPrefix(string(name), "go:") {
			return fmt.Errorf("config: live token bindings cannot run %s in the browser", name)
		}
	}
	for key, c := range effective.Components {
		for _, name := range c.Algorithms {
			if strings.HasPrefix(string(name), "go:") {
				return fmt.Errorf("config: live token bindings cannot run %s for %s in the browser", name, key)
			}
		}
	}
	return nil
}
