package theme

import (
	"bytes"
	"encoding/json"
	"fmt"
	"slices"
	"sync"

	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/themeengine"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
)

// Component overrides component and global token names for one component.
// Algorithm=true derives with the global algorithms; false disables derivation.
// Algorithms selects an independent ordered list and is exclusive with Algorithm.
// CSSVar configures the public CSS variable namespace. Empty Prefix is explicit; empty Key selects an automatic scope key.
type CSSVar struct {
	Prefix option.Value[string]
	Key    string
}

// CSSVarResolved is the namespace actually consumed by a rendered configuration scope.
type CSSVarResolved struct {
	Prefix string
	Key    string
}

type Component struct {
	Token      Token
	Algorithm  option.Value[bool]
	Algorithms []Algorithm
}

// Resolved contains the global tokens and component defaults/changes. Effective
// is the inherited configuration, suitable as the parent of another resolution.
type Resolved struct {
	Effective  Config           `json:"effective"`
	Token      Token            `json:"token"`
	Components map[string]Token `json:"components"`
	// TokenWarnings are pure facts from component algorithm outputs, consumed only by rendered style hooks.
	TokenWarnings map[string][]string `json:"tokenWarnings,omitempty"`
}

var componentKinds = func() map[string]map[string][]string {
	var result map[string]map[string][]string
	if err := json.Unmarshal([]byte(componentKindsJSON), &result); err != nil {
		panic(err)
	}
	return result
}()

var componentOptionalDefaults = func() map[string][]string {
	var result map[string][]string
	if err := json.Unmarshal([]byte(componentOptionalDefaultsJSON), &result); err != nil {
		panic(err)
	}
	return result
}()

func algorithmNames(names []Algorithm) ([]string, error) {
	if names == nil {
		return []string{"default"}, nil
	}
	if len(names) == 0 {
		return nil, fmt.Errorf("theme: algorithm list cannot be empty")
	}
	result := make([]string, len(names))
	for i, name := range names {
		switch name {
		case DefaultAlgorithm, DarkAlgorithm, CompactAlgorithm:
			result[i] = string(name)
		default:
			if !customName.MatchString(string(name)) {
				return nil, fmt.Errorf("theme: unknown algorithm %q", name)
			}
			result[i] = string(name)
		}
	}
	return result, nil
}

// MarshalJSON emits the shared descriptive theme schema, preserving explicit
// false and rejecting null, unsupported component names and malformed tokens.
func (c Config) MarshalJSON() ([]byte, error) {
	token, err := normalize(c.Token)
	if err != nil {
		return nil, err
	}
	if c.Inherit.IsNull() {
		return nil, fmt.Errorf("theme: inherit cannot be null")
	}
	if c.Hashed.IsNull() || c.ZeroRuntime.IsNull() {
		return nil, fmt.Errorf("theme: hashed and zeroRuntime cannot be null")
	}
	if c.CSSVar != nil {
		if err := themestyle.Validate(c.CSSVar.Prefix, c.CSSVar.Key); err != nil {
			return nil, err
		}
	}
	result := map[string]any{"token": token, "components": map[string]any{}}
	if v, ok := c.Hashed.Get(); ok {
		result["hashed"] = v
	}
	if v, ok := c.ZeroRuntime.Get(); ok {
		result["zeroRuntime"] = v
	}
	if c.Algorithm != nil {
		names, err := algorithmNames(c.Algorithm)
		if err != nil {
			return nil, err
		}
		result["algorithm"] = names
	}
	if inherit, ok := c.Inherit.Get(); ok {
		result["inherit"] = inherit
	}
	if c.CSSVar != nil {
		cssVar := map[string]any{}
		if prefix, ok := c.CSSVar.Prefix.Get(); ok {
			cssVar["prefix"] = prefix
		}
		if c.CSSVar.Key != "" {
			cssVar["key"] = c.CSSVar.Key
		}
		result["cssVar"] = cssVar
	}
	components := result["components"].(map[string]any)
	for name, component := range c.Components {
		if _, ok := componentKinds[name]; !ok {
			return nil, fmt.Errorf("theme: unsupported component %q", name)
		}
		tokens, err := normalizeComponent(component.Token, name)
		if err != nil {
			return nil, err
		}
		if component.Algorithm.IsNull() {
			return nil, fmt.Errorf("theme: component algorithm cannot be null")
		}
		if component.Algorithm.IsSet() && component.Algorithms != nil {
			return nil, fmt.Errorf("theme: Algorithm and Algorithms are mutually exclusive for %s", name)
		}
		settings := map[string]any{"token": tokens}
		if enabled, ok := component.Algorithm.Get(); ok {
			mode := "off"
			if enabled {
				mode = "inherit"
			}
			settings["algorithm"] = map[string]any{"mode": mode, "names": []string{}}
		}
		if component.Algorithms != nil {
			names, err := algorithmNames(component.Algorithms)
			if err != nil {
				return nil, err
			}
			settings["algorithm"] = map[string]any{"mode": "custom", "names": names}
		}
		components[name] = settings
	}
	data, err := json.Marshal(result)
	if err != nil {
		return nil, err
	}
	if err = protocol.Validate("ThemeSpec", data); err != nil {
		return nil, err
	}
	return data, nil
}

func (c *Config) UnmarshalJSON(data []byte) error {
	spec, err := protocol.Decode[protocol.ThemeSpec]("ThemeSpec", data)
	if err != nil {
		return err
	}
	next := Config{}
	if spec.Hashed != nil {
		next.Hashed = option.Some(*spec.Hashed)
	}
	if spec.ZeroRuntime != nil {
		next.ZeroRuntime = option.Some(*spec.ZeroRuntime)
	}
	if spec.CssVar != nil {
		next.CSSVar = &CSSVar{}
		if spec.CssVar.Prefix != nil {
			next.CSSVar.Prefix = option.Some(*spec.CssVar.Prefix)
		}
		if spec.CssVar.Key != nil {
			next.CSSVar.Key = *spec.CssVar.Key
		}
	}
	if spec.Algorithm != nil {
		next.Algorithm = make([]Algorithm, len(spec.Algorithm))
		for i, name := range spec.Algorithm {
			next.Algorithm[i] = Algorithm(name)
		}
	}
	if spec.Inherit != nil {
		next.Inherit = option.Some(*spec.Inherit)
	}
	tokenData, err := json.Marshal(spec.Token)
	if err != nil {
		return err
	}
	if string(tokenData) != "null" {
		if err = json.Unmarshal(tokenData, &next.Token); err != nil {
			return err
		}
	}
	if spec.Components != nil {
		next.Components = map[string]Component{}
		for name, settings := range spec.Components {
			component := Component{}
			encoded, err := json.Marshal(settings.Token)
			if err != nil {
				return err
			}
			if string(encoded) != "null" {
				if err = json.Unmarshal(encoded, &component.Token); err != nil {
					return err
				}
			}
			if settings.Algorithm != nil {
				algorithm := settings.Algorithm
				switch algorithm.Mode {
				case "off", "inherit":
					if len(algorithm.Names) != 0 {
						return fmt.Errorf("theme: non-custom component algorithm has names")
					}
					component.Algorithm = option.Some(algorithm.Mode == "inherit")
				case "custom":
					component.Algorithms = make([]Algorithm, len(algorithm.Names))
					for i, value := range algorithm.Names {
						component.Algorithms[i] = Algorithm(value)
					}
				default:
					return fmt.Errorf("theme: invalid component algorithm mode")
				}
			}
			next.Components[name] = component
		}
	}
	if _, err = next.MarshalJSON(); err != nil {
		return err
	}
	*c = next
	return nil
}

var defaultResolved = sync.OnceValues(func() ([]byte, error) { return resolveData(Config{}, nil, nil) })

// Resolve applies ConfigProvider inheritance and component algorithms. A false
// Inherit starts from the upstream defaults. All returned maps belong to this call.
func Resolve(config Config, parent *Resolved) (Resolved, error) {
	return resolve(config, parent, nil)
}
func resolve(config Config, parent *Resolved, registry *Registry) (Resolved, error) {
	var data []byte
	var err error
	if parent == nil && config.Algorithm == nil && len(config.Token) == 0 && len(config.Components) == 0 && !config.Inherit.IsSet() && config.CSSVar == nil && !config.Hashed.IsSet() && !config.ZeroRuntime.IsSet() {
		data, err = defaultResolved()
	} else {
		data, err = resolveData(config, parent, registry)
	}
	if err != nil {
		return Resolved{}, err
	}
	var result Resolved
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	if err = decoder.Decode(&result); err != nil {
		return Resolved{}, err
	}
	if err = result.Validate(); err != nil {
		return Resolved{}, err
	}
	return result, nil
}

// Validate checks the complete scalar token contract and effective configuration.
func (result Resolved) Validate() error {
	if err := validateTokenWarnings(result.TokenWarnings); err != nil {
		return err
	}
	if _, err := result.Effective.MarshalJSON(); err != nil {
		return err
	}
	if _, err := normalize(result.Token); err != nil {
		return err
	}
	if len(result.Token) != len(tokenKinds) || len(result.Components) != len(componentKinds) {
		return fmt.Errorf("theme: incomplete resolved tokens")
	}
	for name, kinds := range componentKinds {
		tokens, ok := result.Components[name]
		if !ok {
			return fmt.Errorf("theme: missing component result %s", name)
		}
		if _, err := normalizeComponent(tokens, name); err != nil {
			return err
		}
		for key := range kinds {
			if _, ok = tokens[key]; !ok && !slices.Contains(componentOptionalDefaults[name], key) {
				return fmt.Errorf("theme: missing default %s.%s", name, key)
			}
		}
	}
	return nil
}

func resolveData(config Config, parent *Resolved, registry *Registry) ([]byte, error) {
	data, err := config.MarshalJSON()
	if err != nil {
		return nil, err
	}
	var local, previous map[string]any
	if err = json.Unmarshal(data, &local); err != nil {
		return nil, err
	}
	if parent != nil {
		encoded, err := parent.Effective.MarshalJSON()
		if err != nil {
			return nil, err
		}
		if err = json.Unmarshal(encoded, &previous); err != nil {
			return nil, err
		}
	}
	result, err := themeengine.ResolveWith(registry.derive, previous, local)
	if err != nil {
		return nil, err
	}
	return json.Marshal(result)
}
