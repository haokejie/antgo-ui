package watermark

import (
	"bytes"
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/state"
	"html"
	"io"
	"math"
	"regexp"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestNestedContentCycleIsRejectedBeforeChildrenRender(t *testing.T) {
	content := make([]any, 1)
	content[0] = content
	calls := 0
	child := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
	component := New(Props{Content: content}, child)
	var body bytes.Buffer
	if err := component.Render(t.Context(), &body); err == nil || !strings.Contains(err.Error(), "content line") || calls != 0 {
		t.Fatal("invalid nested content must return an error without rendering children", err, calls)
	}
}

func TestSSRFreezesPaintAndRendersChildrenOnce(t *testing.T) {
	stops := []ColorStop{{Offset: 0, Color: "red"}, {Offset: 1, Color: "blue"}}
	matrix := &Matrix{1, 0, 0, 1, 2, 3}
	lines := []any{Text{Text: "Original", Font: Font{Color: LinearGradient{X1: 120, Stops: stops, Transform: matrix}}}, ""}
	gap := []float64{0, -4}
	calls := 0
	child := templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		calls++
		_, err := io.WriteString(w, "only-child")
		return err
	})
	component := New(Props{ID: "frozen", Content: lines, Gap: gap, Font: Font{FontFamily: option.Some("")}, Rotate: option.Some(0.0)}, child)
	stops[0].Color = "green"
	matrix[4] = 99
	lines[0] = "Changed"
	gap[0] = 77
	component = config.Provider(config.Props{Watermark: &semantic.Config{Class: "provider", Style: semantic.Style{"position": "absolute"}}}, component)
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	if calls != 1 || strings.Count(body.String(), "only-child") != 1 {
		t.Fatal("child rendered more than once", calls)
	}
	match := regexp.MustCompile(`data-antgo-props="([^"]+)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing public Watermark configuration")
	}
	wire, err := protocol.Decode[protocol.WatermarkConfig]("WatermarkConfig", []byte(html.UnescapeString(match[1])))
	if err != nil {
		t.Fatal(err)
	}
	if len(wire.Content) != 2 || wire.Content[0].Text != "Original" || wire.Content[1].Text != "" || len(wire.Gap) != 2 || wire.Gap[0] != 0 || wire.Gap[1] != -4 || wire.Rotate == nil || *wire.Rotate != 0 || wire.Font.FontFamily == nil || *wire.Font.FontFamily != "" {
		t.Fatal("explicit zero, empty text, empty font family and detached declarations must survive")
	}
	paint := wire.Content[0].Font.Color
	if paint == nil || paint.Stops == nil || (*paint.Stops)[0].Color != "red" || paint.Transform[4] != 2 {
		t.Fatal("paint source was mutated after New")
	}
	if wire.Semantics[0].Styles[0].Properties["position"] != "absolute" || !strings.Contains(body.String(), `class="provider"`) {
		t.Fatalf("Provider ordinary Class/Style was not applied: position=%q class=%q", wire.Semantics[0].Styles[0].Properties["position"], regexp.MustCompile(`class="([^"]*)"`).FindStringSubmatch(body.String()))
	}
}

func TestEmptyGradientStopsSurviveProtocolRoundTrip(t *testing.T) {
	paint, err := encodePaint(LinearGradient{X1: 100})
	if err != nil {
		t.Fatal(err)
	}
	data, err := protocol.Marshal("WatermarkPaint", paint)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Contains(data, []byte(`"stops":[]`)) {
		t.Fatal("empty native gradient must retain its stop list", string(data))
	}
	decoded, err := protocol.Decode[protocol.WatermarkPaint]("WatermarkPaint", data)
	if err != nil || decoded.Stops == nil || len(*decoded.Stops) != 0 {
		t.Fatal("empty gradient round trip failed", err)
	}
}

func TestInvalidDeclarationsReturnErrors(t *testing.T) {
	for name, props := range map[string]Props{
		"content object":          {Content: map[string]any{"text": "wrong"}},
		"nested line":             {Content: []any{[]string{"wrong"}}},
		"nonfinite dimension":     {Width: option.Some(math.Inf(1))},
		"null boolean":            {Inherit: option.Null[bool]()},
		"unsafe image":            {Image: "javascript:alert(1)"},
		"pattern source conflict": {Font: Font{Color: Pattern{Image: "/image.png", ElementID: "canvas"}}},
		"gradient stop":           {Font: Font{Color: LinearGradient{Stops: []ColorStop{{Offset: 2, Color: "red"}}}}},
		"nil paint":               {Font: Font{Color: (*LinearGradient)(nil)}},
	} {
		t.Run(name, func(t *testing.T) {
			var out bytes.Buffer
			if err := New(props).Render(t.Context(), &out); err == nil {
				t.Fatal("invalid declaration was silently accepted")
			}
		})
	}
}

func TestBindingsResolvePathsAndRejectConflictingSources(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	type settings struct {
		Angle float64
		Left  *float64
	}
	model := state.New("preview", settings{Angle: 0})
	angle := state.Field[float64](model, state.Path("Angle"))
	left := state.Field[*float64](model, state.Path("Left"))
	props := Props{Content: "Example", Bind: Bindings{Rotate: angle, OffsetLeft: left}}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, New(props))
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	match := regexp.MustCompile(`data-antgo-props="([^"]+)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing Watermark descriptor")
	}
	wire, err := protocol.Decode[protocol.WatermarkConfig]("WatermarkConfig", []byte(html.UnescapeString(match[1])))
	if err != nil {
		t.Fatal(err)
	}
	b := wire.Bindings
	if b == nil || b.Rotate == nil || b.Rotate.Model != "preview" || len(b.Rotate.Path) != 1 || string(b.Rotate.Path[0]) != `"Angle"` || b.OffsetLeft == nil || b.GapX != nil {
		t.Fatalf("wrong binding paths: %+v", b)
	}
	for name, invalid := range map[string]Props{
		"duplicate rotate":  {Rotate: option.Some(0.0), Bind: Bindings{Rotate: angle}},
		"duplicate content": {Content: "", Bind: Bindings{Content: state.Bind(state.New("label", ""))}},
		"duplicate offset":  {Offset: []float64{0}, Bind: Bindings{OffsetLeft: left}},
		"nullable angle":    {Bind: Bindings{Rotate: state.Field[float64](model, state.Path("Left"))}},
		"wrong field type":  {Bind: Bindings{Content: state.Field[string](model, state.Path("Angle"))}},
		"unsafe number":     {Bind: Bindings{ZIndex: state.Bind(state.New("unsafe", 1e18))}},
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := app.Prepare(t.Context(), antgo.PageProps{}, New(invalid)); err == nil {
				t.Fatal("invalid binding was accepted")
			}
		})
	}
}
