package config

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/haokejie/antgo-ui/internal/devwarning"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/themecss"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
)

// TokenTarget addresses a global token or a token of one named component.
type TokenTarget struct{ Scope, Component, Name string }
type Change struct {
	kind, target string
	data         json.RawMessage
	err          error
	resolve      func(context.Context) (json.RawMessage, error)
}

// SetTheme replaces a scope's local configuration. Parent inheritance is then
// resolved again in the browser, without remounting its components.
func SetTheme(scope string, config theme.Config) Change {
	data, err := config.MarshalJSON()
	return Change{kind: "theme.set", target: scope, data: data, err: err}
}

// SetResolved switches to an already computed, parent-independent snapshot.
// Its versioned Go algorithm names must be registered with the same App.
func SetResolved(scope string, result theme.Resolved) Change {
	if err := result.Validate(); err != nil {
		return Change{err: err}
	}
	config := result.Effective
	config.Inherit = option.Some(false)
	data, err := json.Marshal(struct {
		Spec   theme.Config   `json:"spec"`
		Result theme.Resolved `json:"result"`
	}{config, result})
	return Change{kind: "theme.apply", target: scope, data: data, err: err}
}
func SetToken[T any](target TokenTarget, value T) Change {
	data, err := tokenData(target, value)
	return Change{kind: "theme.token", target: target.Scope, data: data, err: err}
}

// SetTokenFrom reads the latest model value at action execution, including any
// earlier state.Set in the same action group. Built-in algorithms run locally;
// a new Go algorithm result requires the App's explicit theme endpoint.
func SetTokenFrom[T any](target TokenTarget, ref state.Ref[T]) Change {
	return Change{kind: "theme.token", target: target.Scope, resolve: func(ctx context.Context) (json.RawMessage, error) {
		name, initial, err := state.Bind(ref).Resolve(ctx)
		if err != nil {
			return nil, err
		}
		data, err := tokenData(target, initial)
		if err != nil {
			return nil, err
		}
		change, err := protocol.Decode[protocol.TokenChange]("TokenChange", data)
		if err != nil {
			return nil, err
		}
		change.Value = nil
		change.Model = &name
		return protocol.Marshal("TokenChange", change)
	}}
}
func tokenData[T any](target TokenTarget, value T) (json.RawMessage, error) {
	config := theme.Config{Token: theme.Token{target.Name: value}}
	if target.Component != "" {
		config = theme.Config{Components: map[string]theme.Component{target.Component: {Token: theme.Token{target.Name: value}}}}
	}
	data, err := config.MarshalJSON()
	if err != nil {
		return nil, err
	}
	spec, err := protocol.Decode[protocol.ThemeSpec]("ThemeSpec", data)
	if err != nil {
		return nil, err
	}
	change := protocol.TokenChange{Name: target.Name}
	if target.Component == "" {
		change.Value = spec.Token[target.Name]
	} else {
		change.Component = &target.Component
		change.Value = spec.Components[target.Component].Token[target.Name]
	}
	return protocol.Marshal("TokenChange", change)
}

// JSON implements event.Action without depending on event or component packages.
func (c Change) JSON(ctx context.Context) (json.RawMessage, error) {
	if c.err != nil {
		return nil, c.err
	}
	if !themecss.ValidID(c.target) || c.kind == "" {
		return nil, fmt.Errorf("config: invalid action scope or zero action")
	}
	data := c.data
	if c.resolve != nil {
		var err error
		data, err = c.resolve(ctx)
		if err != nil {
			return nil, err
		}
	}
	if c.kind == "theme.apply" && !devwarning.Enabled(ctx) {
		change, err := protocol.Decode[protocol.ThemeChange]("ThemeChange", data)
		if err != nil {
			return nil, err
		}
		change.Result.TokenWarnings = nil
		data, err = protocol.Marshal("ThemeChange", change)
		if err != nil {
			return nil, err
		}
	}
	return protocol.Marshal("Command", protocol.Command{Type: c.kind, Target: c.target, Data: data})
}

// SetVariant replaces a scope's local variant. An empty value restores inheritance.
func SetVariant(scope string, variant Variant) Change {
	if variant != "" && !variantcontext.Valid(variant) {
		return Change{err: fmt.Errorf("config: invalid variant")}
	}
	data, err := protocol.Marshal("VariantChange", protocol.VariantChange{Variant: string(variant)})
	return Change{kind: "config.variant", target: scope, data: data, err: err}
}
