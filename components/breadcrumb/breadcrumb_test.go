package breadcrumb

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"io"
	"strings"
	"testing"
)

func TestConstructorRejectsCyclesBeforeBusinessContent(t *testing.T) {
	title := make([]any, 1)
	title[0] = title
	called := 0
	view := templ.ComponentFunc(func(context.Context, io.Writer) error { called++; return nil })
	component := New(Props{Items: []ItemType{{Title: title}, {Title: view}}})
	var out bytes.Buffer
	if err := component.Render(t.Context(), &out); err == nil || !strings.Contains(err.Error(), "cyclic") {
		t.Fatal(err)
	}
	if called != 0 || out.Len() != 0 {
		t.Fatal("invalid declaration executed business content")
	}
	shared := []any{"a", content.Text("b")}
	if _, err := snapshot(Props{Items: []ItemType{{Title: shared}, {Title: shared}}}); err != nil {
		t.Fatal(err)
	}
}
func TestNativeDataEvaluatorPreservesOrderAndArrayContent(t *testing.T) {
	e, err := newEvaluator(t.Context(), Props{Params: map[string]any{"i": "A", "id": "B"}, ParamOrder: []string{"id", "i"}})
	if err != nil {
		t.Fatal(err)
	}
	defer e.cancel()
	if text, err := e.path("/:id/:id"); err != nil || text != "B/Ad" {
		t.Fatal(text, err)
	}
	body, visible, err := e.title([]any{":id", false, 0})
	if err != nil || !visible {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if err = body.Render(t.Context(), &out); err != nil {
		t.Fatal(err)
	}
	if out.String() != ":id0" {
		t.Fatal(out.String())
	}
	if _, visible, err = e.title(""); err != nil || visible {
		t.Fatal("empty default title became visible")
	}
	if _, visible, err = e.title([]any{}); err != nil || !visible {
		t.Fatal("native empty array lost element presence")
	}
}
