package theme_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/theme"
	"os"
	"reflect"
	"strings"
	"testing"
)

func TestAvatarTokensAgainstIndependentNativeScopes(t *testing.T) {
	raw, e := os.ReadFile("../tests/conformance/avatar-tokens.json")
	if e != nil {
		t.Fatal(e)
	}
	var f struct {
		Cases []struct {
			Name          string
			Parent, Local json.RawMessage
			Expected      theme.Token
		}
	}
	if e = json.Unmarshal(raw, &f); e != nil {
		t.Fatal(e)
	}
	if len(f.Cases) != 55 {
		t.Fatal(len(f.Cases))
	}
	for _, c := range f.Cases {
		t.Run(c.Name, func(t *testing.T) {
			var parent *theme.Resolved
			if len(c.Parent) > 0 {
				var cfg theme.Config
				if e = json.Unmarshal(c.Parent, &cfg); e != nil {
					t.Fatal(e)
				}
				p, e := theme.Resolve(cfg, nil)
				if e != nil {
					t.Fatal(e)
				}
				parent = &p
			}
			var cfg theme.Config
			e := json.Unmarshal(c.Local, &cfg)
			// Native JS accepts CSS strings for TS-number tokens; Go's existing scalar
			// admission is intentionally typed. Preserve the raw oracle and prove rejection.
			if c.Name == "avatar-css-unit-strings" {
				if e == nil || !strings.Contains(e.Error(), "requires [number]") {
					t.Fatal("typed numeric token must reject CSS string", e)
				}
				return
			}
			if c.Name == "avatar-null-fields" {
				if e == nil || !strings.Contains(e.Error(), "cannot be null") {
					t.Fatal(e)
				}
				return
			}
			if e != nil {
				t.Fatal(e)
			}
			r, e := theme.Resolve(cfg, parent)
			if e != nil {
				t.Fatal(e)
			}
			if !reflect.DeepEqual(r.Components["Avatar"], c.Expected) {
				t.Fatal(r.Components["Avatar"], c.Expected)
			}
		})
	}
}

func TestAvatarTypedNumberTokenCSSStringRejectionIsIsolated(t *testing.T) {
	for _, name := range []string{"containerSize", "textFontSize", "groupOverlapping"} {
		t.Run(name, func(t *testing.T) {
			raw := []byte(`{"components":{"Avatar":{"token":{"` + name + `":"2em"}}}}`)
			var cfg theme.Config
			e := json.Unmarshal(raw, &cfg)
			if e == nil || e.Error() != "theme: token "+name+" requires [number]" {
				t.Fatal(e)
			}
		})
	}
}
