package result_test

import (
	"bytes"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/result"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/internal/themestyle"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/theme"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func resultPage(t *testing.T, settings config.Props, head templ.Component, development bool) (string, string) {
	t.Helper()
	app, err := antgo.New(antgo.Options{Development: development})
	if err != nil {
		t.Fatal(err)
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{Config: settings, Head: head}, antgo.Group(
		result.New(result.Props{ID: "first"}), result.New(result.Props{ID: "second", Status: result.Error})))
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
	return b.String(), h.String()
}

func TestResultScopedStyles(t *testing.T) {
	for _, dev := range []bool{false, true} {
		body, head := resultPage(t, config.Props{}, nil, dev)
		hash := "css-13xtzji"
		if dev {
			hash = "css-dev-only-do-not-override-13xtzji"
		}
		if strings.Count(body, `data-antgo-structural-hash="`+hash+`"`) != 2 ||
			!strings.Contains(strings.Join(strings.Fields(body), " "), "ant-result-info "+hash) ||
			strings.Count(head, `data-antgo-shared-style="antgo-result-style-`) != 1 ||
			!strings.Contains(head, `:where([class~="`+hash+`"]):where([class~="ant-result"])`) {
			t.Fatalf("mode %t did not share one scoped SSR stylesheet", dev)
		}
	}
	settings := config.Props{PrefixCls: "acme", IconPrefixCls: "glyph", Theme: &theme.Config{
		CSSVar: &theme.CSSVar{Prefix: option.Some("MyBrand")},
	}}
	body, head := resultPage(t, settings, nil, false)
	if !strings.Contains(strings.Join(strings.Fields(body), " "), "acme-result-info "+themestyle.HashClass("MyBrand", true, false)) ||
		!strings.Contains(head, `[class~="glyph"]{font-size:var(--my-brand-result-icon-font-size)`) ||
		!strings.Contains(head, `var(--my-brand-color-success)`) {
		t.Fatal("Result did not preserve independent component, variable, and icon prefixes")
	}
	settings.Theme.Hashed = option.Some(false)
	body, head = resultPage(t, settings, nil, false)
	if !strings.Contains(body, `data-antgo-structural-hash=""`) || !strings.Contains(head, `:where([class~="acme-result"])`) || strings.Contains(head, `:where([class~="css-`) {
		t.Fatal("unhashed Result emitted a scoped hash")
	}
}

func TestResultZeroRuntimeStyles(t *testing.T) {
	settings := config.Props{Theme: &theme.Config{ZeroRuntime: option.Some(true)}}
	body, head := resultPage(t, settings, nil, false)
	if !strings.Contains(body, "css-13xtzji") || strings.Contains(head, `data-antgo-shared-style="antgo-result-style-`) || strings.Contains(head, "result-static-") {
		t.Fatal("zero-runtime Result implicitly installed a structural style")
	}
	_, head = resultPage(t, settings, result.Styles(), false)
	if !strings.Contains(head, "result-static-") {
		t.Fatal("explicit default static style missing")
	}
	settings.PrefixCls = "shop"
	settings.IconPrefixCls = "glyph"
	_, head = resultPage(t, settings, result.Styles(), false)
	if !strings.Contains(head, `:where([class~="shop-result"])`) || !strings.Contains(head, `[class~="glyph"]`) || !strings.Contains(head, `var(--shop-result-icon-font-size)`) {
		t.Fatal("explicit custom static style missing")
	}
}
