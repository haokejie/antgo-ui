package screenstyles_test

import (
	"fmt"
	"github.com/haokejie/antgo-ui/internal/schema/backtopstyles"
	"github.com/haokejie/antgo-ui/internal/schema/calendarstyles"
	"github.com/haokejie/antgo-ui/internal/schema/formstyles"
	"github.com/haokejie/antgo-ui/internal/schema/liststyles"
	"github.com/haokejie/antgo-ui/internal/schema/modalstyles"
	"github.com/haokejie/antgo-ui/internal/schema/paginationstyles"
	"github.com/haokejie/antgo-ui/internal/schema/screenstyles"
	"github.com/haokejie/antgo-ui/theme"
	"math"
	"strings"
	"testing"
)

type renderer func(screenstyles.RegisterStyle, string, string, string, string, string, string, map[string]any) error

func TestScopedWidthQueries(t *testing.T) {
	token, err := theme.Compute(theme.Config{})
	if err != nil {
		t.Fatal(err)
	}
	for i, key := range []string{"screenXS", "screenXSMax", "screenSM", "screenSMMin", "screenSMMax", "screenMD", "screenMDMin", "screenMDMax", "screenLG", "screenLGMin", "screenLGMax", "screenXLMin", "screenXXLMin", "screenXXXLMin"} {
		token[key] = float64(500+i) + .5
	}
	cases := []struct {
		name   string
		render renderer
		values []int
	}{
		{"backtop", backtopstyles.Register, []int{505, 500}},
		{"calendar", calendarstyles.Register, []int{500}},
		{"form", formstyles.Register, []int{501, 504, 507, 510}},
		{"list", liststyles.Register, []int{505, 502}},
		{"modal", modalstyles.Register, []int{504, 503, 506, 509, 511, 512, 513}},
		{"pagination", paginationstyles.Register, []int{508, 502}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			sheets := map[string]string{}
			add := func(id string, build func() string) error {
				css := build()
				if prev, ok := sheets[id]; ok && prev != css {
					return fmt.Errorf("collision on %s", id)
				}
				sheets[id] = css
				return nil
			}
			for _, scope := range []string{"outer", "inner"} {
				if err := c.render(add, "demo", "hash", "ant", "app", "my-icon", scope, token); err != nil {
					t.Fatal(err)
				}
			}
			if len(sheets) != 3 {
				t.Fatalf("want one common sheet and two scope sheets, got %d", len(sheets))
			}
			for id, css := range sheets {
				if !strings.HasPrefix(id, "antgo-media-") {
					if strings.Contains(css, "@media (min-width") || strings.Contains(css, "max-width: 768px") {
						t.Fatal("unscoped width rule")
					}
					continue
				}
				if strings.Count(css, "@media") != len(c.values) {
					t.Fatal(css)
				}
				if strings.Contains(css, "__MEDIA_SCOPE__") || strings.Contains(css, "__HASH__") {
					t.Fatal("unexpanded media marker")
				}
				if strings.Contains(css, "data-antgo-theme=\"outer\"") == strings.Contains(css, "data-antgo-theme=\"inner\"") {
					t.Fatal("invalid scope")
				}
				for _, width := range c.values {
					if !strings.Contains(css, fmt.Sprintf("%d.5px)", width)) {
						t.Errorf("missing %d.5px", width)
					}
				}
			}
		})
	}
}
func TestInvalidMediaTokensDoNotRegisterPartialRules(t *testing.T) {
	for _, width := range []any{nil, math.NaN(), math.Inf(1), "0px){}"} {
		called := false
		err := backtopstyles.Register(func(string, func() string) error { called = true; return nil }, "demo", "", "ant", "ant", "anticon", "root", map[string]any{"screenMD": 800.0, "screenXS": width})
		if err == nil || called {
			t.Fatal("invalid width was accepted or a partial sheet escaped")
		}
	}
}
