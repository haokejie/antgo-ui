package theme_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/theme"
	"os"
	"reflect"
	"testing"
)

func TestResultTokensAgainstIndependentNativeScopes(t *testing.T) {
	raw, err := os.ReadFile("../tests/conformance/result-tokens.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		Cases []struct {
			Name     string
			Parent   *theme.Config
			Local    theme.Config
			Expected theme.Token
		}
	}
	if err = json.Unmarshal(raw, &fixture); err != nil {
		t.Fatal(err)
	}
	if len(fixture.Cases) != 56 {
		t.Fatal(len(fixture.Cases))
	}
	for _, c := range fixture.Cases {
		t.Run(c.Name, func(t *testing.T) {
			var parent *theme.Resolved
			if c.Parent != nil {
				p, err := theme.Resolve(*c.Parent, nil)
				if err != nil {
					t.Fatal(err)
				}
				parent = &p
			}
			result, err := theme.Resolve(c.Local, parent)
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(result.Components["Result"], c.Expected) {
				t.Fatal(result.Components["Result"], c.Expected)
			}
		})
	}
}
