package theme_test

import (
	"github.com/haokejie/antgo-ui/theme"
	"testing"
)

func TestTimelineOptionalNodeTokensAcceptOverrides(t *testing.T) {
	base, err := theme.Resolve(theme.Config{}, nil)
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"dotBg", "dotSize"} {
		if _, exists := base.Components["Timeline"][name]; exists {
			t.Fatalf("native absent default became a value: %s", name)
		}
	}
	custom, err := theme.Resolve(theme.Config{Components: map[string]theme.Component{
		"Timeline": {Token: theme.Token{"dotBg": "#722ed1", "dotSize": 14, "tailWidth": "2px"}},
	}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	for name, want := range map[string]any{"dotBg": "#722ed1", "dotSize": float64(14), "tailWidth": "2px"} {
		if got := custom.Components["Timeline"][name]; got != want {
			t.Fatalf("%s = %#v, want %#v", name, got, want)
		}
	}
}
