package divider_test

import (
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/divider"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"slices"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestNativeAbsentSizeAndContentPresence(t *testing.T) {
	for _, node := range []content.Node{content.Bool(true), content.Number(0), content.View(templ.NopComponent)} {
		body, _, err := prepare(t, antgo.Options{}, antgo.PageProps{}, divider.New(divider.Props{ID: "title", Title: node}))
		if err != nil || !strings.Contains(body, `data-antgo-divider-title="true"`) || !strings.Contains(body, `data-antgo-divider-size=""`) {
			t.Fatalf("logical title %s: %s %v", node.Kind(), body, err)
		}
	}
	for _, node := range []content.Node{content.Null(), content.Bool(false), content.Text("")} {
		body, _, err := prepare(t, antgo.Options{}, antgo.PageProps{}, divider.New(divider.Props{Title: node}))
		if err != nil || !strings.Contains(body, `data-antgo-divider-title="false"`) {
			t.Fatalf("empty title %s: %s %v", node.Kind(), body, err)
		}
	}
	_, _, err := prepare(t, antgo.Options{}, antgo.PageProps{}, divider.New(divider.Props{Title: content.Text("one")}, antgo.Text("two")))
	if err == nil {
		t.Fatal("accepted two title sources")
	}
	seen := false
	_, _, err = prepare(t, antgo.Options{}, antgo.PageProps{Config: config.Props{ComponentSize: config.Small}},
		config.Provider(config.Props{Theme: &theme.Config{Inherit: option.Some(false)}}, divider.New(divider.Props{ResolveSemantic: func(info semantic.Info) semantic.Slots {
			p := info.Props.(divider.Props)
			if p.Size != config.Small || p.ID != "" || p.Style != nil || p.ClassNames != nil {
				t.Fatalf("resolver props changed: %+v", p)
			}
			seen = true
			return semantic.Slots{}
		}})))
	if err != nil || !seen {
		t.Fatal(seen, err)
	}
}

func TestNumericMarginAndNativeAttributes(t *testing.T) {
	attrs := templ.Attributes{"dir": "rtl", "lang": "ar", "role": "presentation"}
	body, head, err := prepare(t, antgo.Options{}, antgo.PageProps{}, divider.New(divider.Props{
		Title: content.Text("title"), TitlePlacement: divider.Start, OrientationMarginNumber: option.Some(-12.5), Attrs: attrs,
	}))
	if err != nil || !strings.Contains(head, `margin-inline-start:-12.5px;`) || !strings.Contains(body, `dir="rtl"`) || !strings.Contains(body, `lang="ar"`) || strings.Contains(body, `role="presentation"`) || attrs["role"] != "presentation" {
		t.Fatal(body, head, err)
	}
	_, _, err = prepare(t, antgo.Options{}, antgo.PageProps{}, divider.New(divider.Props{OrientationMargin: option.Some("12"), OrientationMarginNumber: option.Some(12.0)}))
	if err == nil {
		t.Fatal("accepted two margin sources")
	}
}

func TestHashModesAndExplicitZeroRuntimeStyles(t *testing.T) {
	for _, development := range []bool{false, true} {
		body, head, err := prepare(t, antgo.Options{Development: development}, antgo.PageProps{}, divider.New(divider.Props{}))
		wanted := "css-13xtzji"
		if development {
			wanted = "css-dev-only-do-not-override-13xtzji"
		}
		if err != nil || !strings.Contains(body, wanted) || !strings.Contains(head, `data-antgo-shared-style="antgo-divider-style-`) {
			t.Fatal(body, head, err)
		}
	}
	settings := &theme.Config{Hashed: option.Some(false), ZeroRuntime: option.Some(true)}
	body, head, err := prepare(t, antgo.Options{}, antgo.PageProps{Config: config.Props{Theme: settings}}, divider.New(divider.Props{}))
	if err != nil || strings.Contains(body, "css-13xtzji") || strings.Contains(head, `data-antgo-shared-style="antgo-divider-style-`) || strings.Contains(head, "divider-static-") {
		t.Fatal(body, head, err)
	}
	_, head, err = prepare(t, antgo.Options{}, antgo.PageProps{Config: config.Props{Theme: settings}, Head: divider.Styles()}, divider.New(divider.Props{}))
	if err != nil || !strings.Contains(head, "divider-static-") {
		t.Fatal(head, err)
	}
}

func TestClassNonASCIIWhitespaceIsLiteral(t *testing.T) {
	name := "\u00a0caller\u00a0"
	body, _, err := prepare(t, antgo.Options{}, antgo.PageProps{}, divider.New(divider.Props{Class: name, ClassNames: semantic.ClassNames{"root": "\u00a0semantic\u00a0"}}))
	if err != nil || !strings.Contains(body, name) || !strings.Contains(body, "\u00a0semantic\u00a0") {
		t.Fatal(body, err)
	}
}

func TestBareRailCallerClassesRemainExplicit(t *testing.T) {
	body, _, err := prepare(t, antgo.Options{}, antgo.PageProps{}, divider.New(divider.Props{ClassNames: semantic.ClassNames{"rail": "css-13xtzji"}}))
	_, caller, _ := strings.Cut(body, `data-antgo-css-var-caller="`)
	caller, _, _ = strings.Cut(caller, `"`)
	if err != nil || !slices.Contains(strings.Fields(caller), "css-13xtzji") {
		t.Fatal(body, err)
	}
}
