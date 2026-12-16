package semanticstyles

import (
	"context"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/semantic"
)

type registryKey struct{}

func WithRegistry(ctx context.Context, registry *semantic.Registry) context.Context {
	return context.WithValue(ctx, registryKey{}, registry)
}
func Registry(ctx context.Context) *semantic.Registry {
	registry, _ := ctx.Value(registryKey{}).(*semantic.Registry)
	return registry
}
func Reference(ref *protocol.SemanticResolverRef) semantic.Ref {
	return semantic.Ref{Name: ref.Name, Component: ref.Component, Registry: ref.Registry}
}
func Runtime(registry *semantic.Registry) *protocol.SemanticRuntime {
	if registry == nil {
		return nil
	}
	result := &protocol.SemanticRuntime{Definitions: []protocol.SemanticResolverDefinition{}, Stamp: registry.Stamp()}
	for _, definition := range registry.Definitions() {
		result.Definitions = append(result.Definitions, protocol.SemanticResolverDefinition{Name: definition.Name, Component: definition.Component})
	}
	return result
}
func ValidateReference(ctx context.Context, defaults *protocol.SemanticDefaults, component string) error {
	if defaults == nil || defaults.Resolve == nil {
		return nil
	}
	return Registry(ctx).Validate(Reference(defaults.Resolve), component)
}
