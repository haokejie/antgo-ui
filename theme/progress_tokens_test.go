package theme_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/theme"
	"os"
	"reflect"
	"regexp"
	"testing"
)

func TestProgressTokensAgainstIndependentNativeScopes(t *testing.T) {
	nullError := regexp.MustCompile(`^theme: token (circleTextColor|remainingColor|circleTextFontSize) cannot be null$`)
	raw, err := os.ReadFile("../tests/conformance/progress-tokens.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixture struct {
		Cases []struct {
			Name     string
			Parent   json.RawMessage
			Local    json.RawMessage
			Expected theme.Token
		}
	}
	if err = json.Unmarshal(raw, &fixture); err != nil {
		t.Fatal(err)
	}
	if len(fixture.Cases) != 55 {
		t.Fatal(len(fixture.Cases))
	}
	for _, c := range fixture.Cases {
		t.Run(c.Name, func(t *testing.T) {
			var parent *theme.Resolved
			if len(c.Parent) > 0 {
				var cfg theme.Config
				if err := json.Unmarshal(c.Parent, &cfg); err != nil {
					t.Fatal(err)
				}
				p, err := theme.Resolve(cfg, nil)
				if err != nil {
					t.Fatal(err)
				}
				parent = &p
			}
			var cfg theme.Config
			if err := json.Unmarshal(c.Local, &cfg); err != nil {
				if c.Name == "progress-null-fields" {
					if !nullError.MatchString(err.Error()) {
						t.Fatal(err)
					}
					return
				}
				t.Fatal(err)
			}
			result, err := theme.Resolve(cfg, parent)
			if c.Name == "progress-null-fields" {
				if err == nil || !nullError.MatchString(err.Error()) {
					t.Fatal("null tokens must reject with a concrete field/type error", err)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(result.Components["Progress"], c.Expected) {
				t.Fatal(result.Components["Progress"], c.Expected)
			}
		})
	}
}
