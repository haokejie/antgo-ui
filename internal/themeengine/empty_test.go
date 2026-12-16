package themeengine

import (
	"testing"
)

func TestEmptyGlobalPaletteAndAlpha(t *testing.T) {
	for _, row := range []struct{ fg, bg, want string }{{"rgba(100,200,50,.4)", "#102030", "#326331"}, {"rgba(100,200,50,.4)", "rgba(10,20,30,.5)", "#3d7b29b3"}, {"rgba(255,0,0,.5)", "blue", "#800080"}, {"rgba(0,0,0,0)", "rgba(0,0,0,0)", "#00000000"}, {"var(--foreground)", "#fff", "var(--foreground)"}, {"rgba(1,2,3,.4)", "var(--background)", "rgba(1,2,3,.4)"}, {"#123456", "white", "#123456"}, {"#fff", "#000", "#ffffff"}} {
		token := map[string]any{"colorFillTertiary": row.fg, "colorTextQuaternary": row.fg, "colorFill": row.fg, "colorFillSecondary": row.fg, "colorFillQuaternary": row.fg, "colorBgContainer": row.bg}
		palette, err := EmptyColors(token)
		if err != nil {
			t.Fatal(err)
		}
		for key, value := range palette {
			want := row.want
			if key == "icon" {
				want = row.bg
			}
			if value != want {
				t.Fatal(row, key, value, want)
			}
		}
	}
	for _, algorithm := range []string{"default", "dark", "compact"} {
		token, err := Compute(nil, []string{algorithm})
		if err != nil {
			t.Fatal(err)
		}
		palette, err := EmptyColors(token)
		if err != nil {
			t.Fatal(err)
		}
		want := "#d9d9d9"
		if algorithm == "dark" {
			want = "#3e3e3e"
		}
		if palette["detail"] != want {
			t.Fatal(algorithm, palette)
		}
	}
	if _, err := EmptyColors(map[string]any{}); err == nil {
		t.Fatal("missing palette accepted")
	}
}
