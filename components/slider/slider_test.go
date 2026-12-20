package slider

import (
	"bytes"
	"context"
	"encoding/json"
	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/rendering"
	"github.com/haokejie/antgo-ui/semantic"
	"html"
	"io"
	"regexp"
	"strings"
	"testing"
)

func TestPreparedSourcesAndDeclaredArraySnapshot(t *testing.T) {
	values := []float64{20, 80}
	calls := 0
	mark := content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		calls++
		_, err := io.WriteString(w, `<b>live mark</b>`)
		return err
	}))
	component := New(Props[[]float64]{RenderMode: rendering.Server, ID: "range", Range: true, AriaDescribedByForHandle: []string{"min-hint", "max-hint"}, DefaultValue: option.Some(values), Marks: []Mark{{Value: 20, Label: mark}}, Styles: semantic.Styles{"handle": {"left": ""}}})
	values[0] = 55
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		t.Fatal(err)
	}
	var body, scripts, head bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	if err = page.Scripts().Render(t.Context(), &scripts); err != nil {
		t.Fatal(err)
	}
	if err = page.Head().Render(t.Context(), &head); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body.String(), `data-antgo-semantic-part="track-0"`) || !strings.Contains(head.String(), "width:60%") {
		t.Fatal("SSR lost its actual track or numeric layout CSS")
	}
	if !strings.Contains(body.String(), `aria-describedby="min-hint"`) || !strings.Contains(body.String(), `aria-describedby="max-hint"`) {
		t.Fatal("per-handle descriptions lost")
	}
	if calls != 1 || strings.Count(body.String(), "live mark") != 1 {
		t.Fatalf("Go mark rendered %d times", calls)
	}
	match := regexp.MustCompile(`data-antgo-component="slider"[^>]*data-antgo-props="([^"]+)"`).FindStringSubmatch(body.String())
	if len(match) != 2 {
		t.Fatal("missing Slider descriptor")
	}
	var config struct {
		DefaultValue []float64 `json:"defaultValue"`
	}
	if err = json.Unmarshal([]byte(html.UnescapeString(match[1])), &config); err != nil {
		t.Fatal(err)
	}
	if len(config.DefaultValue) != 2 || config.DefaultValue[0] != 20 {
		t.Fatal("New retained mutable value list", config.DefaultValue)
	}
	if !strings.Contains(scripts.String(), `"slider"`) {
		t.Fatal("prepared page omitted Slider resource")
	}
	if strings.Contains(body.String(), `</div> <div`) || strings.Contains(body.String(), `</span> <div`) {
		t.Fatal("framework added whitespace between Slider children")
	}
}

func TestNullHasNoHandleAndStillPreparesTooltipResource(t *testing.T) {
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, New(Props[float64]{ID: "empty", Value: option.Null[float64]()}))
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = page.Body().Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	if strings.Contains(body.String(), `role="slider"`) {
		t.Fatal("explicit null created a real handle")
	}
	if !strings.Contains(body.String(), `data-antgo-slider-tooltips="empty"`) {
		t.Fatal("missing finite scalar Tooltip prototype")
	}
}
