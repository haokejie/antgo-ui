package theme_test

import (
	"errors"
	"reflect"
	"sync"
	"testing"

	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
)

func brand(seed, previous theme.Token) (theme.Token, error) {
	seed["controlHeight"] = seed["controlHeight"].(float64) + 4
	return theme.Builtin(theme.DefaultAlgorithm, seed, previous)
}
func TestRegisteredAlgorithmSharesAliasAndComponentRules(t *testing.T) {
	name := theme.Algorithm("go:brand@1")
	registry, err := theme.NewRegistry(theme.Definition{Name: name, Derive: brand})
	if err != nil {
		t.Fatal(err)
	}
	config := theme.Config{Algorithm: []theme.Algorithm{name}, Token: theme.Token{"colorPrimary": "#7b2cbf"}, Components: map[string]theme.Component{"Button": {Algorithm: option.Some(true), Token: theme.Token{"controlHeight": 40}}}}
	result, err := registry.Resolve(config, nil)
	if err != nil {
		t.Fatal(err)
	}
	if result.Token["controlHeight"] != float64(36) || result.Token["colorPrimary"] != "#7b2cbf" || result.Components["Button"]["controlHeight"] != float64(44) {
		t.Fatal("custom algorithm or component pipeline lost")
	}
	if _, err = theme.Resolve(config, nil); err == nil {
		t.Fatal("unregistered algorithm ran")
	}
	componentOnly, err := registry.Resolve(theme.Config{Components: map[string]theme.Component{"Button": {Algorithms: []theme.Algorithm{name}, Token: theme.Token{"controlHeight": 40}}}}, nil)
	if err != nil || componentOnly.Token["controlHeight"] != float64(32) || componentOnly.Components["Button"]["controlHeight"] != float64(44) {
		t.Fatalf("component-only Go algorithm: %v", err)
	}
	reset, err := registry.Resolve(theme.Config{Inherit: option.Some(false)}, &result)
	if err != nil || reset.Token["controlHeight"] != float64(32) {
		t.Fatalf("inherit=false: %v", err)
	}
	inherited, err := registry.Resolve(theme.Config{Token: theme.Token{"borderRadius": 0}}, &result)
	if err != nil || inherited.Token["controlHeight"] != float64(36) || inherited.Token["borderRadius"] != float64(0) {
		t.Fatalf("inheritance: %v", err)
	}
	compact, err := registry.Compute(theme.Config{Algorithm: []theme.Algorithm{name, theme.CompactAlgorithm}})
	if err != nil || compact["controlHeight"] != float64(32) {
		t.Fatalf("chain order: %v", err)
	}
	result.Token["controlHeight"] = float64(-1)
	names := registry.Algorithms()
	names[0] = "changed"
	if registry.Algorithms()[0] != string(name) {
		t.Fatal("registry names alias caller")
	}
	var wg sync.WaitGroup
	for range 8 {
		wg.Go(func() {
			actual, e := registry.Compute(theme.Config{Algorithm: []theme.Algorithm{name}})
			if e != nil || actual["controlHeight"] != float64(36) {
				t.Errorf("concurrent isolation: %v", e)
			}
		})
	}
	wg.Wait()
}
func TestRegistryRejectsInvalidDefinitionsAndDerivedContracts(t *testing.T) {
	for _, definitions := range [][]theme.Definition{
		{{Name: "default", Derive: brand}}, {{Name: "go:brand", Derive: brand}}, {{Name: "go:brand@1"}}, {{Name: "go:brand@1", Derive: brand}, {Name: "go:brand@1", Derive: brand}},
	} {
		if _, err := theme.NewRegistry(definitions...); err == nil {
			t.Fatal("invalid registry accepted")
		}
	}
	sentinel := errors.New("custom failure")
	for _, derivative := range []theme.Derivative{
		func(theme.Token, theme.Token) (theme.Token, error) { return nil, sentinel },
		func(theme.Token, theme.Token) (theme.Token, error) { return theme.Token{"colorPrimary": "#000"}, nil },
		func(seed, previous theme.Token) (theme.Token, error) {
			result, err := brand(seed, previous)
			result["controlHeight"] = "invalid"
			return result, err
		},
		func(theme.Token, theme.Token) (theme.Token, error) { panic(sentinel) },
	} {
		registry, err := theme.NewRegistry(theme.Definition{Name: "go:failure@1", Derive: derivative})
		if err != nil {
			t.Fatal(err)
		}
		if _, err = registry.Compute(theme.Config{Algorithm: []theme.Algorithm{"go:failure@1"}}); err == nil {
			t.Fatal("invalid derivative accepted")
		}
	}
	registry, _ := theme.NewRegistry(theme.Definition{Name: "go:error@1", Derive: func(theme.Token, theme.Token) (theme.Token, error) { return nil, sentinel }})
	if _, err := registry.Compute(theme.Config{Algorithm: []theme.Algorithm{"go:error@1"}}); !errors.Is(err, sentinel) {
		t.Fatalf("error identity lost: %v", err)
	}
	first, _ := theme.NewRegistry(theme.Definition{Name: "go:b@1", Derive: brand}, theme.Definition{Name: "go:a@2", Derive: brand})
	second, _ := theme.NewRegistry(theme.Definition{Name: "go:a@2", Derive: brand}, theme.Definition{Name: "go:b@1", Derive: brand})
	if first.Stamp() != second.Stamp() || !reflect.DeepEqual(first.Algorithms(), second.Algorithms()) {
		t.Fatal("unstable registry stamp")
	}
	var empty *theme.Registry
	zero := new(theme.Registry)
	if empty.Stamp() != zero.Stamp() || !reflect.DeepEqual(empty.Algorithms(), zero.Algorithms()) {
		t.Fatal("empty registry mismatch")
	}
}

func TestBuiltinWrappersPreserveFirstDerivativeAndPreviousMap(t *testing.T) {
	for _, name := range []theme.Algorithm{theme.DefaultAlgorithm, theme.DarkAlgorithm, theme.CompactAlgorithm} {
		t.Run(string(name), func(t *testing.T) {
			custom := theme.Algorithm("go:wrapper-" + string(name) + "@1")
			registry, err := theme.NewRegistry(theme.Definition{Name: custom, Derive: func(seed, previous theme.Token) (theme.Token, error) { return theme.Builtin(name, seed, previous) }})
			if err != nil {
				t.Fatal(err)
			}
			for _, before := range [][]theme.Algorithm{nil, {theme.DarkAlgorithm}, {theme.DefaultAlgorithm, theme.CompactAlgorithm}} {
				expected, err := theme.Compute(theme.Config{Algorithm: append(append([]theme.Algorithm{}, before...), name), Token: theme.Token{"colorPrimary": "#7b2cbf", "borderRadius": 0}})
				if err != nil {
					t.Fatal(err)
				}
				actual, err := registry.Compute(theme.Config{Algorithm: append(append([]theme.Algorithm{}, before...), custom), Token: theme.Token{"colorPrimary": "#7b2cbf", "borderRadius": 0}})
				if err != nil {
					t.Fatal(err)
				}
				if !reflect.DeepEqual(actual, expected) {
					t.Fatal("wrapper changed upstream tokens")
				}
			}
		})
	}
}
