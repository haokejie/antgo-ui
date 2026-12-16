package colorpicker

import (
	"bytes"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"strings"
	"testing"
)

func TestSSRPreparesRealControlsWithAnAtomicColorSource(t *testing.T) {
	blue, err := Parse("#1677ff")
	if err != nil {
		t.Fatal(err)
	}
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	var output bytes.Buffer
	view := New(Props{ID: "color-ssr-controls", Value: option.Some(blue), Open: option.Some(true), ShowText: true, AllowClear: true, Mode: []Mode{Single, GradientMode}})
	if err = view.Render(ctx, &output); err != nil {
		t.Fatal(err)
	}
	markup := output.String()
	for _, component := range []string{"colorpicker", "popover", "slider", "input", "inputnumber", "selectbox", "segmented"} {
		if !strings.Contains(markup, `data-antgo-component="`+component+`"`) {
			t.Errorf("missing real %s controller", component)
		}
	}
	if strings.Contains(markup, ` style="`) {
		t.Fatal("ColorPicker SSR bypassed managed CSP styles")
	}
}
