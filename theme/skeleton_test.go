package theme_test

import (
	"github.com/haokejie/antgo-ui/theme"
	"testing"
)

func TestSkeletonDeprecatedColorPrecedenceAndDefaults(t *testing.T) {
	for _, row := range []struct {
		token    theme.Token
		from, to string
	}{{theme.Token{"color": "red", "colorGradientEnd": "blue"}, "red", "blue"}, {theme.Token{"gradientFromColor": "green", "gradientToColor": "yellow"}, "green", "yellow"}, {theme.Token{"color": "red", "colorGradientEnd": "blue", "gradientFromColor": "green", "gradientToColor": "yellow"}, "green", "yellow"}, {theme.Token{"color": "red", "gradientFromColor": ""}, "", "rgba(0,0,0,0.15)"}} {
		result, err := theme.Resolve(theme.Config{Components: map[string]theme.Component{"Skeleton": {Token: row.token}}}, nil)
		if err != nil {
			t.Fatal(err)
		}
		actual := result.Components["Skeleton"]
		if actual["gradientFromColor"] != row.from || actual["gradientToColor"] != row.to {
			t.Fatal(row, actual)
		}
	}
	for _, algorithm := range []theme.Algorithm{theme.DefaultAlgorithm, theme.DarkAlgorithm, theme.CompactAlgorithm} {
		result, err := theme.Resolve(theme.Config{Algorithm: []theme.Algorithm{algorithm}}, nil)
		if err != nil {
			t.Fatal(err)
		}
		s := result.Components["Skeleton"]
		if len(s) != 8 || s["gradientFromColor"] != result.Token["colorFillContent"] || s["titleHeight"] != result.Token["controlHeight"].(float64)/2 {
			t.Fatal(algorithm, s)
		}
	}
}
