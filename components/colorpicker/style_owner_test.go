package colorpicker

import (
	"bytes"
	"github.com/haokejie/antgo-ui/internal/configuration"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/semanticstyles"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"regexp"
	"strings"
	"testing"
)

func TestColorSSRSeparatesSemanticAndMutablePresentationStyles(t *testing.T) {
	color, err := Parse("#1677ff")
	if err != nil {
		t.Fatal(err)
	}
	scope := render.NewScope()
	ctx := render.WithScope(t.Context(), scope)
	ctx, _, err = configuration.Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
	if err != nil {
		t.Fatal(err)
	}
	var output bytes.Buffer
	if err = New(Props{
		ID:    "color-style-owner",
		Value: option.Some(color),
		Styles: semantic.Styles{
			"root":       {"padding": "4px"},
			"popup.root": {"color": "rgb(1, 2, 3)"},
		},
		ClassNames: semantic.ClassNames{"popup.root": "custom-popup"},
	}).Render(ctx, &output); err != nil {
		t.Fatal(err)
	}
	owner := "color-style-owner-root"
	head := string(scope.StyleElements("nonce"))
	css := func(id, expectedOwner string) string {
		t.Helper()
		pattern := `<style id="` + regexp.QuoteMeta(id) + `" data-antgo-component-style="` + regexp.QuoteMeta(expectedOwner) + `"[^>]*>(.*?)</style>`
		found := regexp.MustCompile(pattern).FindStringSubmatch(head)
		if len(found) != 2 {
			t.Fatalf("missing stylesheet %s", id)
		}
		return found[1]
	}
	canonical := css(semanticstyles.ID(owner), owner)
	if !strings.Contains(canonical, "padding:4px;") || strings.Contains(canonical, "popup.root") || strings.Contains(canonical, "rgb(1, 2, 3)") || strings.Contains(canonical, "data-antgo-colorpicker-owner") {
		t.Fatalf("canonical sheet contains another style owner's declarations: %s", canonical)
	}
	geometry := css(semanticstyles.ID(owner)+"-motion-colorpicker", owner+":motion:colorpicker")
	if !strings.Contains(geometry, `data-antgo-colorpicker-owner="color-style-owner"`) || strings.Contains(geometry, "data-antgo-semantic-owner") {
		t.Fatalf("mutable presentation sheet has the wrong owner: %s", geometry)
	}
}
