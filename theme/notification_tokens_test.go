package theme_test

import (
	"testing"

	"github.com/haokejie/antgo-ui/theme"
)

func TestNotificationOptionalBackgroundsAndWidthUnion(t *testing.T) {
	base, err := theme.Resolve(theme.Config{}, nil)
	if err != nil {
		t.Fatal(err)
	}
	tokens := base.Components["Notification"]
	if len(tokens) != 3 || tokens["width"] != float64(384) || tokens["zIndexPopup"] != float64(2050) || tokens["progressBg"] != "linear-gradient(90deg, #69b1ff, #1677ff)" {
		t.Fatal("pinned native defaults changed", tokens)
	}
	for _, width := range []any{float64(0), float64(312.5), "min(90vw, 420px)"} {
		custom, err := theme.Resolve(theme.Config{Components: map[string]theme.Component{
			"Notification": {Token: theme.Token{"width": width, "colorSuccessBg": "#123456"}},
		}}, nil)
		if err != nil {
			t.Fatal(err)
		}
		if got := custom.Components["Notification"]; got["width"] != width || got["colorSuccessBg"] != "#123456" {
			t.Fatal("native optional/string-number contract changed", got)
		}
	}
	for _, invalid := range []any{nil, 123.0} {
		if _, err := theme.Resolve(theme.Config{Components: map[string]theme.Component{
			"Notification": {Token: theme.Token{"colorSuccessBg": invalid}},
		}}, nil); err == nil {
			t.Fatal("background requires a color string", invalid)
		}
	}
}
