package theme

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"strings"

	"github.com/haokejie/antgo-ui/internal/themeengine"
)

// Derivative returns a complete map token, before upstream alias/override rules.
// Inputs are private copies. Implementations must be pure and safe for concurrent
// calls; use Builtin to extend an existing algorithm without copying its rules.
type Derivative func(seed, previous Token) (Token, error)
type Definition struct {
	Name   Algorithm
	Derive Derivative
}

// Registry is immutable after construction and belongs to one application.
// Versioned names identify semantics: change the version whenever rules change.
type Registry struct {
	algorithms map[Algorithm]Derivative
	names      []string
	stamp      string
}

var customName = regexp.MustCompile(`^go:[a-z][a-z0-9-]{0,63}@[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`)

func NewRegistry(definitions ...Definition) (*Registry, error) {
	r := &Registry{algorithms: map[Algorithm]Derivative{}}
	for _, definition := range definitions {
		if !customName.MatchString(string(definition.Name)) || definition.Derive == nil {
			return nil, fmt.Errorf("theme: invalid Go algorithm definition %q", definition.Name)
		}
		if _, exists := r.algorithms[definition.Name]; exists {
			return nil, fmt.Errorf("theme: duplicate Go algorithm %q", definition.Name)
		}
		r.algorithms[definition.Name] = definition.Derive
		r.names = append(r.names, string(definition.Name))
	}
	slices.Sort(r.names)
	if r.names == nil {
		r.names = []string{}
	}
	hash := sha256.Sum256([]byte(strings.Join(r.names, "\n")))
	r.stamp = hex.EncodeToString(hash[:])
	return r, nil
}

// Algorithms returns the registered, versioned names in stable order.
func (r *Registry) Algorithms() []string {
	if r == nil {
		return []string{}
	}
	return append([]string{}, r.names...)
}
func (r *Registry) Stamp() string {
	if r == nil || r.stamp == "" {
		hash := sha256.Sum256(nil)
		return hex.EncodeToString(hash[:])
	}
	return r.stamp
}
func (r *Registry) Resolve(config Config, parent *Resolved) (Resolved, error) {
	return resolve(config, parent, r)
}
func (r *Registry) Compute(config Config) (Token, error) {
	result, err := r.Resolve(config, nil)
	if err != nil {
		return nil, err
	}
	return result.Token, nil
}

// Builtin applies one built-in derivative without alias conversion. A nil
// previous token has the same meaning as the first derivative in a chain.
func Builtin(name Algorithm, seed, previous Token) (Token, error) {
	if name != DefaultAlgorithm && name != DarkAlgorithm && name != CompactAlgorithm {
		return nil, fmt.Errorf("theme: Builtin requires a built-in algorithm")
	}
	input, err := normalizeBuiltinInput(seed)
	if err != nil {
		return nil, err
	}
	if previous != nil {
		previous, err = normalizeBuiltinInput(previous)
		if err != nil {
			return nil, err
		}
	}
	return themeengine.Builtin(string(name), input, previous)
}
func normalizeBuiltinInput(token Token) (Token, error) { return normalizeComponent(token, "*") }

var mapKinds = func() map[string]string {
	var result map[string]string
	if err := json.Unmarshal([]byte(mapKindsJSON), &result); err != nil {
		panic(err)
	}
	return result
}()

func (r *Registry) derive(name, component string, seed, previous map[string]any) (map[string]any, error) {
	if r == nil || r.algorithms[Algorithm(name)] == nil {
		return nil, fmt.Errorf("theme: unregistered Go algorithm %q", name)
	}
	result, err := r.algorithms[Algorithm(name)](seed, previous)
	if err != nil {
		return nil, fmt.Errorf("theme: algorithm %s: %w", name, err)
	}
	normalized, err := normalizeComponent(result, component)
	if err != nil {
		return nil, fmt.Errorf("theme: algorithm %s: %w", name, err)
	}
	required := make(Token, len(mapKinds))
	for key := range mapKinds {
		value, ok := normalized[key]
		if !ok {
			return nil, fmt.Errorf("theme: algorithm %s missing map token %s", name, key)
		}
		required[key] = value
	}
	if _, err := normalize(required); err != nil {
		return nil, fmt.Errorf("theme: algorithm %s: %w", name, err)
	}
	return normalized, nil
}
