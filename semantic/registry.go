package semantic

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"regexp"
	"slices"
	"strings"
)

// Ref is a serializable reference to an App's registered, versioned resolver.
// Registry identifies named capabilities, not the function's source-code hash.
type Ref struct {
	Name      string `json:"name"`
	Component string `json:"component"`
	Registry  string `json:"registry"`
}

func (r Ref) IsSet() bool { return r != (Ref{}) }

var resolverName = regexp.MustCompile(`^go:[a-z][a-z0-9-]{0,63}@[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`)
var componentName = regexp.MustCompile(`^[A-Z][A-Za-z0-9]{0,63}$`)
var registryStamp = regexp.MustCompile(`^[a-f0-9]{64}$`)

func (r Ref) Validate() error {
	if !resolverName.MatchString(r.Name) || !componentName.MatchString(r.Component) || !registryStamp.MatchString(r.Registry) {
		return fmt.Errorf("semantic: invalid resolver reference %q", r.Name)
	}
	return nil
}

type Definition struct {
	Name      string
	Component string
	Resolve   Resolver
}
type Descriptor struct{ Name, Component string }

// Registry is immutable and App-local. Resolver functions must be pure and safe
// for concurrent calls; change their versioned name when their semantics change.
type Registry struct {
	definitions map[string]Definition
	descriptors []Descriptor
	stamp       string
}

func NewRegistry(definitions ...Definition) (*Registry, error) {
	r := &Registry{definitions: map[string]Definition{}, descriptors: []Descriptor{}}
	for _, definition := range definitions {
		if !resolverName.MatchString(definition.Name) || !componentName.MatchString(definition.Component) || definition.Resolve == nil {
			return nil, fmt.Errorf("semantic: invalid resolver definition %q", definition.Name)
		}
		if _, exists := r.definitions[definition.Name]; exists {
			return nil, fmt.Errorf("semantic: duplicate resolver %q", definition.Name)
		}
		r.definitions[definition.Name] = definition
		r.descriptors = append(r.descriptors, Descriptor{Name: definition.Name, Component: definition.Component})
	}
	slices.SortFunc(r.descriptors, func(a, b Descriptor) int { return strings.Compare(a.Name, b.Name) })
	identities := []string{}
	for _, entry := range r.descriptors {
		identities = append(identities, entry.Name+"\x00"+entry.Component)
	}
	sum := sha256.Sum256([]byte(strings.Join(identities, "\n")))
	r.stamp = hex.EncodeToString(sum[:])
	return r, nil
}
func (r *Registry) Stamp() string {
	if r == nil || r.stamp == "" {
		sum := sha256.Sum256(nil)
		return hex.EncodeToString(sum[:])
	}
	return r.stamp
}
func (r *Registry) Definitions() []Descriptor {
	if r == nil {
		return []Descriptor{}
	}
	return append([]Descriptor{}, r.descriptors...)
}
func (r *Registry) Ref(name string) (Ref, error) {
	if r == nil {
		return Ref{}, fmt.Errorf("semantic: unregistered resolver %q", name)
	}
	definition, exists := r.definitions[name]
	if !exists {
		return Ref{}, fmt.Errorf("semantic: unregistered resolver %q", name)
	}
	return Ref{Name: name, Component: definition.Component, Registry: r.Stamp()}, nil
}
func (r *Registry) Validate(ref Ref, component string) error {
	if err := ref.Validate(); err != nil {
		return err
	}
	if ref.Component != component {
		return fmt.Errorf("semantic: resolver %s belongs to %s, not %s", ref.Name, ref.Component, component)
	}
	if r == nil || ref.Registry != r.Stamp() {
		return fmt.Errorf("semantic: resolver registry mismatch")
	}
	definition, exists := r.definitions[ref.Name]
	if !exists || definition.Component != component {
		return fmt.Errorf("semantic: unregistered resolver %q", ref.Name)
	}
	return nil
}
func (r *Registry) Resolve(ref Ref, info Info) (Slots, error) {
	if err := r.Validate(ref, ref.Component); err != nil {
		return Slots{}, err
	}
	result := r.definitions[ref.Name].Resolve(info)
	return Clone(result), nil
}

// Clone returns independent maps, including each part's CSS declarations.
func Clone(value Slots) Slots {
	result := Slots{ClassNames: ClassNames{}, Styles: Styles{}}
	for part, name := range value.ClassNames {
		result.ClassNames[part] = name
	}
	for part, style := range value.Styles {
		result.Styles[part] = Style{}
		for key, value := range style {
			result.Styles[part][key] = value
		}
	}
	return result
}
