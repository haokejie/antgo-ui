package anchor

import (
	"bytes"
	"context"
	"io"
	"math"
	"strings"
	"testing"

	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
)

func TestTitleValuesPreserveScalarsArraysAndActualGoContent(t *testing.T) {
	calls := 0
	goTitle := templ.ComponentFunc(func(_ context.Context, out io.Writer) error {
		calls++
		_, err := io.WriteString(out, "<strong>Go</strong>")
		return err
	})
	input := []any{"first", 0, false, content.Null(), goTitle}
	frozen := freezeTitle(input)
	input[0] = "changed"
	component, wire, attribute, err := title(frozen)
	if err != nil {
		t.Fatal(err)
	}
	if calls != 0 || attribute != nil || wire.Kind != "array" || wire.Array.Length != 5 || wire.Array.Items["0"].Kind != "string" || wire.Array.Items["4"].Kind != "undefined" {
		t.Fatal(calls, wire)
	}
	var body bytes.Buffer
	if err = component.Render(t.Context(), &body); err != nil {
		t.Fatal(err)
	}
	if calls != 1 || body.String() != "first0<strong>Go</strong>" {
		t.Fatal(calls, body.String())
	}
	_, number, _, err := title(math.Copysign(0, -1))
	if err != nil || number.Number == nil || *number.Number != "-0" {
		t.Fatal(number, err)
	}
}

func TestDeclarationCyclesFailBeforeCloningOrExecutingGoTitles(t *testing.T) {
	calls := 0
	goTitle := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return nil })
	titleCycle := make([]any, 2)
	titleCycle[0], titleCycle[1] = goTitle, titleCycle
	validator := newDeclarationValidator()
	if err := validator.title(titleCycle, 0); err == nil || !strings.Contains(err.Error(), "cyclic Title array") {
		t.Fatal("cyclic title was not rejected", err)
	}
	if len(validator.stack) != 0 {
		t.Fatal("title recursion stack retained failed traversal")
	}
	itemCycle := make([]Item, 1)
	itemCycle[0].Title, itemCycle[0].Children = goTitle, itemCycle
	if err := validator.items(itemCycle, 0); err == nil || !strings.Contains(err.Error(), "cyclic Items children") {
		t.Fatal("cyclic items were not rejected", err)
	}
	if calls != 0 || len(validator.stack) != 0 {
		t.Fatal("validation executed Go content or retained recursion stack", calls)
	}
}

func TestSharedNonCyclicDeclarationsRemainValidAndFreezeIndependently(t *testing.T) {
	shared := []any{"shared", []any{1}}
	input := []any{shared, shared}
	if err := newDeclarationValidator().title(input, 0); err != nil {
		t.Fatal(err)
	}
	frozen := freezeTitle(input)
	shared[0] = "changed"
	component, _, _, err := title(frozen)
	if err != nil {
		t.Fatal(err)
	}
	var body bytes.Buffer
	if err = component.Render(t.Context(), &body); err != nil || body.String() != "shared1shared1" {
		t.Fatal(body.String(), err)
	}
	children := []Item{{Title: "shared"}}
	if err = newDeclarationValidator().items([]Item{{Children: children}, {Children: children}}, 0); err != nil {
		t.Fatal(err)
	}
	// These slices share a starting pointer but have different finite contents.
	prefix := []any{"leaf", nil}
	prefix[1] = prefix[:1]
	if err = newDeclarationValidator().title(prefix, 0); err != nil {
		t.Fatal(err)
	}
	items := make([]Item, 2)
	items[0].Title, items[1].Children = "leaf", items[:1]
	if err = newDeclarationValidator().items(items, 0); err != nil {
		t.Fatal(err)
	}
}

func TestDeclarationDepthAndNodeBudgetsApplyBeforeFreeze(t *testing.T) {
	var nested any = "leaf"
	for range declarationDepth {
		nested = []any{nested}
	}
	if err := newDeclarationValidator().title(nested, 0); err != nil {
		t.Fatal("valid ComputedValue depth was rejected", err)
	}
	if err := newDeclarationValidator().title([]any{nested}, 0); err == nil || !strings.Contains(err.Error(), "nesting") {
		t.Fatal("over-depth title was accepted", err)
	}
	if err := newDeclarationValidator().title(make([]any, declarationNodes), 0); err == nil || !strings.Contains(err.Error(), "node budget") {
		t.Fatal("unfolded copy budget was not enforced", err)
	}
	items := []Item{{Title: "leaf"}}
	for range declarationDepth + 1 {
		items = []Item{{Children: items}}
	}
	if err := newDeclarationValidator().items(items, 0); err == nil || !strings.Contains(err.Error(), "nesting") {
		t.Fatal("over-depth items were accepted", err)
	}
}

func TestHrefPreservesNativeNavigationBoundary(t *testing.T) {
	for _, href := range []string{
		"javascript:alert(1)", "JaVaScRiPt:alert(1)", "\x00\x1f \tjavascript:alert(1)",
		"java\nscript:alert(1)", strings.Join(strings.Split("javascript", ""), "\r\n\t") + ":alert(1)",
	} {
		if err := validateHref(href); err == nil {
			t.Fatalf("executable href accepted: %q", href)
		}
	}
	for _, href := range []string{
		"", "#ok", "/docs?next=javascript:example", "../docs#two", "https://example.test/#one",
		"//example.test/path", "mailto:hello@example.test", "tel:+123", "ftp://example.test/",
		"javaſcript:example", "java\vscript:example",
	} {
		if err := validateHref(href); err != nil {
			t.Fatalf("ordinary href rejected: %q: %v", href, err)
		}
	}
}
