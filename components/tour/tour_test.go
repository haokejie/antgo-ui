package tour

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/theme"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func direct(t *testing.T, p Props, defaults *config.TourConfig) (string, protocol.TourConfig, error) {
	t.Helper()
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, _, e := configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if e != nil {
		t.Fatal(e)
	}
	var out bytes.Buffer
	var child templ.Component = New(p)
	if defaults != nil {
		child = config.Provider(config.Props{Tour: defaults}, child)
	}
	e = child.Render(ctx, &out)
	if e != nil {
		return out.String(), protocol.TourConfig{}, e
	}
	m := regexp.MustCompile(`data-antgo-props="([^"]*)"`).FindStringSubmatch(out.String())
	if len(m) != 2 {
		t.Fatal("missing descriptor")
	}
	var c protocol.TourConfig
	e = json.Unmarshal([]byte(html.UnescapeString(m[1])), &c)
	return out.String(), c, e
}
func TestInertSourcesPrepareRealContentOnce(t *testing.T) {
	calls := map[string]int{}
	p := Props{ID: "tour-once", Steps: []Step{{Title: content.Text("First")}, {Title: content.Text("Second")}}}
	for i := range p.Steps {
		p.Steps[i].Description = content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			r := ContentRole(ctx)
			name := fmt.Sprintf("%s:%d:%s", r.Owner, r.Step, r.Part)
			calls[name]++
			return input.New(input.Props{ID: fmt.Sprintf("%s-input-%d", r.Owner, r.Step), Key: key.String(name)}).Render(ctx, w)
		}))
	}
	body, c, e := direct(t, p, nil)
	if e != nil {
		t.Fatal(e)
	}
	if len(c.Steps) != 2 || strings.Count(body, "data-antgo-tour-source=") != 2 || strings.Count(body, `data-antgo-component="input"`) != 2 {
		t.Fatal("inert source topology")
	}
	for _, name := range []string{"tour-once:0:description", "tour-once:1:description"} {
		if calls[name] != 1 {
			t.Fatal(calls)
		}
	}
	if !strings.Contains(body, `id="tour-once" hidden`) || strings.Contains(body, "data-antgo-tour-popup=") {
		t.Fatal("SSR must stay inert")
	}
}
func TestBindingsKeepControlledPresenceAndAllowDefaults(t *testing.T) {
	opened := state.New("tour-test-open", false)
	current := state.New("tour-test-current", 1)
	_, c, e := direct(t, Props{ID: "tour-bind", DefaultOpen: option.Some(true), BindOpen: state.Bind(opened), DefaultCurrent: option.Some(0), BindCurrent: state.Bind(current), Steps: []Step{{}, {}}}, nil)
	if e != nil {
		t.Fatal(e)
	}
	if c.Open == nil || *c.Open || c.OpenBinding == nil || c.CurrentBinding == nil || c.Current != 1 || !c.CurrentControlled || !c.OpenControlled || c.RawOpen == nil || *c.RawOpen {
		t.Fatal(c)
	}
	_, implicit, e := direct(t, Props{Steps: []Step{{}}}, nil)
	if e != nil {
		t.Fatal(e)
	}
	if implicit.Open != nil || implicit.RawOpen != nil || implicit.OpenControlled {
		t.Fatal("implicit open changed")
	}
}
func TestMaskStyleOrderAndStepMapReplacement(t *testing.T) {
	p := Props{ID: "tour-styles", Style: semantic.Style{"opacity": "0.8"}, Styles: semantic.Styles{"root": {"color": "blue"}, "mask": {"opacity": "0.7"}, "title": {"color": "red"}}, Steps: []Step{{Style: semantic.Style{"width": "320px"}, Styles: semantic.Styles{"description": {"color": "green"}}}}}
	_, c, e := direct(t, p, &config.TourConfig{Config: semantic.Config{Style: semantic.Style{"outline-width": "2px"}, Styles: semantic.Styles{"mask": {"outline-width": "1px"}}}})
	if e != nil {
		t.Fatal(e)
	}
	get := func(state protocol.SemanticState, part, name string) string {
		for _, style := range state.Styles {
			if style.Part == part {
				return style.Properties[name]
			}
		}
		return ""
	}
	s := c.Steps[0]
	if get(s.MaskSemantics, "mask", "opacity") != "0.8" || get(s.MaskSemantics, "mask", "outline-width") != "2px" || get(s.MaskSemantics, "mask", "color") != "blue" {
		t.Fatal(s.MaskSemantics)
	}
	if get(s.Semantics, "title", "color") != "" || get(s.Semantics, "description", "color") != "green" || s.PopupStyle.Properties["width"] != "320px" {
		t.Fatal(s.Semantics)
	}
}
func TestResolvedCloseAndScrollSourceFacts(t *testing.T) {
	_, c, e := direct(t, Props{ID: "tour-rules", CloseIcon: content.Bool(false), ScrollIntoView: false, Steps: []Step{{}, {Closable: ClosableOptions{CloseIcon: content.Text("Dismiss")}, ScrollIntoView: false}}}, nil)
	if e != nil {
		t.Fatal(e)
	}
	if c.Steps[0].Closable || !c.Steps[1].Closable {
		t.Fatal(c.Steps)
	}
	if c.Steps[0].Scroll.Block == nil || *c.Steps[0].Scroll.Block != "center" || c.Steps[1].Scroll.Boolean == nil || *c.Steps[1].Scroll.Boolean {
		t.Fatal("source per-step default scroll")
	}
}

func TestStepStylesPreserveOmissionAndExplicitEmptyReplacement(t *testing.T) {
	for _, tc := range []struct {
		name   string
		styles semantic.Styles
		want   string
	}{
		{name: "omitted", want: "12px"},
		{name: "empty", styles: semantic.Styles{}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			p := Props{ID: "tour-step-styles", Styles: semantic.Styles{"section": {"border-width": "2px"}}, Steps: []Step{{Styles: tc.styles}}}
			_, c, err := direct(t, p, &config.TourConfig{Config: semantic.Config{Styles: semantic.Styles{"section": {"border-radius": "12px"}}}})
			if err != nil {
				t.Fatal(err)
			}
			var section protocol.SemanticStyle
			for _, style := range c.Steps[0].Semantics.Styles {
				if style.Part == "section" {
					section = style
				}
			}
			if got := section.Properties["border-radius"]; got != tc.want {
				t.Fatalf("radius = %q, want %q", got, tc.want)
			}
			wantBorder := ""
			if tc.styles == nil {
				wantBorder = "2px"
			}
			if got := section.Properties["border-width"]; got != wantBorder {
				t.Fatalf("border = %q, want %q", got, wantBorder)
			}
		})
	}
}

func TestSharedContentRendersOnceWithinOneSlot(t *testing.T) {
	calls := 0
	draft := Shared(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		if got := ContentRole(ctx); got != (Role{"shared", 1, "description"}) {
			t.Fatalf("declaration role: %#v", got)
		}
		return input.New(input.Props{ID: "one-draft"}).Render(ctx, w)
	}))
	body, _, err := direct(t, Props{ID: "shared", Steps: []Step{{}, {Description: draft}, {Description: draft}}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if calls != 1 || strings.Count(body, `id="one-draft"`) != 1 || strings.Count(body, `data-antgo-tour-shared="1"`) != 2 {
		t.Fatal("shared declaration was lost or duplicated")
	}
	broken := Shared(templ.NopComponent)
	for _, steps := range [][]Step{{{Title: Shared(nil)}}, {{Description: broken}, {Cover: broken}}} {
		if _, _, err := direct(t, Props{Steps: steps}, nil); err == nil {
			t.Fatal("expected invalid Shared to fail")
		}
	}
}
