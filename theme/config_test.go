package theme_test

import (
	"encoding/json"
	"os"
	"reflect"
	"testing"

	"github.com/haokejie/antgo-ui/theme"
)

func TestUpstreamConfigScopes(t *testing.T) {
	data, err := os.ReadFile("../internal/themeengine/testdata/scopes.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures struct {
		Cases []struct {
			Name     string
			Parent   *theme.Config
			Local    theme.Config
			Expected struct {
				Token      theme.Token
				Components map[string]theme.Token
			}
		}
	}
	if err = json.Unmarshal(data, &fixtures); err != nil {
		t.Fatal(err)
	}
	for _, test := range fixtures.Cases {
		t.Run(test.Name, func(t *testing.T) {
			var parent *theme.Resolved
			if test.Parent != nil {
				value, err := theme.Resolve(*test.Parent, nil)
				if err != nil {
					t.Fatal(err)
				}
				parent = &value
			}
			result, err := theme.Resolve(test.Local, parent)
			if err != nil {
				t.Fatal(err)
			}
			for name, want := range test.Expected.Token {
				if !reflect.DeepEqual(result.Token[name], want) {
					t.Errorf("global %s=%v want %v", name, result.Token[name], want)
				}
			}
			for component, values := range test.Expected.Components {
				for name, want := range values {
					if !reflect.DeepEqual(result.Components[component][name], want) {
						t.Errorf("%s.%s=%v want %v", component, name, result.Components[component][name], want)
					}
				}
				if len(result.Components[component]) != len(values) {
					t.Errorf("%s keys differ", component)
				}
			}
		})
	}
}

func TestResolvedDefaultOwnership(t *testing.T) {
	first, err := theme.Resolve(theme.Config{}, nil)
	if err != nil {
		t.Fatal(err)
	}
	first.Token["colorPrimary"] = "#bad"
	first.Components["Button"]["fontWeight"] = 900
	next, err := theme.Resolve(theme.Config{}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if next.Token["colorPrimary"] != "#1677ff" || next.Components["Button"]["fontWeight"] != float64(400) {
		t.Fatal("default result mutated across calls")
	}
}
