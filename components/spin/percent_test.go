package spin_test

import (
	"bytes"
	"strings"
	"testing"

	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/spin"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
)

// ExamplePercentIndicator renders a live textual indicator and derives its
// opacity from the same percent binding used by the built-in progress ring.
func ExamplePercentIndicator() {
	progress := state.New("upload-percent", 42.5)
	_ = spin.New(spin.Props{
		BindPercent:     state.Bind(progress),
		RenderIndicator: spin.PercentIndicator,
		Styles: semantic.Styles{"indicator": {
			"width":   "auto",
			"opacity": "calc(0.3 + " + spin.PercentCSS + " * 0.007)",
		}},
	})
}

func TestPercentIndicatorAndStyles(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name   string
		props  spin.Props
		number string
	}{
		{"omitted", spin.Props{}, ""},
		{"explicit zero", spin.Props{Percent: option.Some(0.0)}, "0"},
		{"unclamped", spin.Props{Percent: option.Some(127.25)}, "127.25"},
		{"negative", spin.Props{Percent: option.Some(-3.5)}, "-3.5"},
		{"automatic", spin.Props{AutoPercent: true}, "0"},
		{"bound", spin.Props{BindPercent: state.Bind(state.New("upload-percent", 42.5))}, "42.5"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			props := tc.props
			props.ID = "live-spin"
			props.RenderIndicator = spin.PercentIndicator
			props.Styles = semantic.Styles{"description": {"opacity": "calc(" + spin.PercentCSS + " / 100)"}}
			page, err := app.Prepare(t.Context(), antgo.PageProps{}, spin.New(props))
			if err != nil {
				t.Fatal(err)
			}
			var b, h bytes.Buffer
			if err = page.Body().Render(t.Context(), &b); err != nil {
				t.Fatal(err)
			}
			if err = page.Head().Render(t.Context(), &h); err != nil {
				t.Fatal(err)
			}
			body, head := b.String(), h.String()
			if !strings.Contains(body, `data-antgo-spin-percent-text="true"`) || strings.Contains(body, ` style="`) {
				t.Fatalf("invalid percentage root %s", body)
			}
			if tc.number == "" {
				if strings.Contains(body, ` percent="`) || strings.Contains(body, "%</span>") || strings.Contains(head, "--antgo-spin-percent:") {
					t.Fatal("omitted percent became a numeric value")
				}
				return
			}
			if !strings.Contains(body, ` percent="`+tc.number+`"`) || !strings.Contains(body, ">"+tc.number+"%</span>") {
				t.Fatalf("incorrect initial indicator %s", body)
			}
			if !strings.Contains(head, `[data-antgo-component="spin"][data-antgo-semantic-owner="live-spin"]{--antgo-spin-percent:`+tc.number+`;}`) {
				t.Fatal("missing owner-specific numeric CSS property")
			}
		})
	}
}

func TestOrdinarySpinDoesNotCreatePercentSheet(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, spin.New(spin.Props{AutoPercent: true}))
	if err != nil {
		t.Fatal(err)
	}
	var h bytes.Buffer
	if err = page.Head().Render(t.Context(), &h); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(h.String(), "--antgo-spin-percent:") {
		t.Fatal("unexpected percentage variable for an ordinary indicator")
	}
}
