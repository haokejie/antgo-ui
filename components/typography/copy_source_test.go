package typography_test

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	ty "github.com/haokejie/antgo-ui/components/typography"
	"github.com/haokejie/antgo-ui/content"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestTypographyCopyTextSourceSnapshotsValueAndPointerDeclarations(t *testing.T) {
	for _, pointer := range []bool{false, true} {
		source := ty.CopyTextSource{URL: "/copy-text?document=report", Headers: map[string]string{"X-Copy-Source": "report"}, WithCredentials: true}
		var text any = source
		if pointer {
			text = &source
		}
		config := &ty.CopyConfig{Text: text, Format: "text/html"}
		component := ty.Paragraph(ty.ParagraphProps{Props: ty.Props{ID: "copy-source-snapshot", Content: content.Text("报告摘要")}, Copyable: config})
		source.URL, source.WithCredentials = "/changed", false
		source.Headers["X-Copy-Source"] = "changed"
		config.Format, config.Text = "text/plain", "changed"
		_, body, _, _ := renderTypographySSR(t, component, nil)
		wire := typographyPayload(t, body, "copy-source-snapshot")
		if wire.Copy == nil || wire.Copy.Source == nil {
			t.Fatal("explicit copy source missing")
		}
		got := wire.Copy.Source
		if got.Url != "/copy-text?document=report" || got.Headers["X-Copy-Source"] != "report" || !got.WithCredentials || wire.Copy.Format != "text/html" || wire.Copy.Text.Kind != "undefined" || wire.Copy.Expression != nil {
			t.Fatal("copy source observed later mutations or manufactured a scalar", wire.Copy)
		}
	}
}

func TestTypographyCopyTextSourceRejectsInvalidDeclarationsBeforeContent(t *testing.T) {
	var nilSource *ty.CopyTextSource
	for _, raw := range []any{
		nilSource,
		ty.CopyTextSource{},
		ty.CopyTextSource{URL: "copy-text"},
		ty.CopyTextSource{URL: "//outside.test/copy-text"},
		ty.CopyTextSource{URL: "javascript:alert(1)"},
		ty.CopyTextSource{URL: "https://user:pass@outside.test/copy-text"},
		ty.CopyTextSource{URL: "/copy\\text"},
		ty.CopyTextSource{URL: "/copy-text", Headers: map[string]string{"Bad Header": "value"}},
		ty.CopyTextSource{URL: "/copy-text", Headers: map[string]string{"X-Copy": "value\r\nother"}},
		ty.CopyTextSource{URL: "/copy-text", Headers: map[string]string{"X-Copy": "报告"}},
	} {
		calls := 0
		app, err := antgo.New(antgo.Options{})
		if err != nil {
			t.Fatal(err)
		}
		component := ty.Paragraph(ty.ParagraphProps{Props: ty.Props{ID: "copy-source-invalid", Content: content.View(templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil }))}, Copyable: ty.CopyConfig{Text: raw}})
		_, err = app.Prepare(t.Context(), antgo.PageProps{}, component)
		if err == nil || !strings.Contains(err.Error(), "copy text") || calls != 0 {
			t.Fatal("invalid copy source reached business content", raw, err, calls)
		}
	}
}

func TestTypographyCopyTextSourcePreservesOmissionAndEmptyHeaderMap(t *testing.T) {
	for _, text := range []any{nil, "", "literal", ty.CopyTextSource{URL: "https://example.test/copy-text"}} {
		calls := 0
		_, body, _, _ := renderTypographySSR(t, ty.Text(ty.TextProps{Props: ty.Props{ID: "copy-source-presence", Content: content.View(templ.ComponentFunc(func(ctx context.Context, writer io.Writer) error {
			calls++
			return templ.Raw("<span>Go 报告</span>").Render(ctx, writer)
		}))}, Copyable: ty.CopyConfig{Text: text}}), nil)
		wire := typographyPayload(t, body, "copy-source-presence")
		if calls != 1 || wire.Copy == nil {
			t.Fatal("copy source re-rendered ordinary Go content", calls)
		}
		if _, source := text.(ty.CopyTextSource); source {
			if wire.Copy.Source == nil || wire.Copy.Source.Headers == nil || len(wire.Copy.Source.Headers) != 0 || wire.Copy.Source.WithCredentials {
				t.Fatal("copy source omitted an explicit transport field", wire.Copy)
			}
		} else if wire.Copy.Source != nil {
			t.Fatal("scalar or omitted Text manufactured an HTTP source")
		}
	}
}
