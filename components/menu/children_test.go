package menu

import (
	"bytes"
	"context"
	"errors"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/contents"
	"github.com/haokejie/antgo-ui/key"
	"github.com/haokejie/antgo-ui/semantic"
)

func TestChildCollectionDefersLabelsAndConsumesNestedSlotsOnce(t *testing.T) {
	parentCalls, nestedCalls, labelCalls := 0, 0, 0
	label := content.View(templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		labelCalls++
		_, err := io.WriteString(w, "actual label")
		return err
	}))
	nested := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		nestedCalls++
		return Fragment(Child(Item{Key: key.String("leaf"), Label: label})).Render(ctx, w)
	})
	parent := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		parentCalls++
		if err := Child(Item{Key: key.String("sub"), Label: content.Text("Sub")}).Render(templ.WithChildren(ctx, nested), w); err != nil {
			return err
		}
		return Fragment(
			Child(Item{Type: Group, Key: key.String("group"), Label: content.Text("Group")}, Child(Item{Key: key.String("grouped"), Label: content.Text("Grouped")})),
			Child(Item{Type: Divider, Key: key.String("divider")}),
		).Render(ctx, w)
	})
	items, err := collectChildren(t.Context(), nil, parent)
	if err != nil || len(items) != 3 || parentCalls != 1 || nestedCalls != 1 || labelCalls != 0 {
		t.Fatalf("collection: items=%d parent=%d nested=%d labels=%d err=%v", len(items), parentCalls, nestedCalls, labelCalls, err)
	}
	if items[0].Key != key.String("sub") || len(items[0].Children) != 1 || items[0].Children[0].Key != key.String("leaf") || items[1].Type != Group || len(items[1].Children) != 1 || items[2].Type != Divider {
		t.Fatal("nested declarations lost their item kind or order", items)
	}
	var output bytes.Buffer
	if err := contents.Render(items[0].Children[0].Label, nil).Render(t.Context(), &output); err != nil || output.String() != "actual label" || labelCalls != 1 {
		t.Fatal("label must render only at its actual content position", output.String(), labelCalls, err)
	}
}

func TestChildFreezesItemsAndTypedChildrenOverrideNestedDeclarations(t *testing.T) {
	attrs := templ.Attributes{"data-business": "before"}
	style := semantic.Style{"color": "red"}
	typed := []Item{{Key: key.String("typed"), Label: content.Text("Typed")}}
	node := Child(Item{Key: key.String("parent"), Attrs: attrs, Style: style, Children: typed}, templ.ComponentFunc(func(context.Context, io.Writer) error {
		t.Fatal("typed children must ignore legacy content")
		return nil
	}))
	attrs["data-business"], style["color"], typed[0].Label = "after", "blue", content.Text("Changed")
	items, err := collectChildren(t.Context(), []templ.Component{node}, templ.NopComponent)
	if err != nil || len(items) != 1 || items[0].Attrs["data-business"] != "before" || items[0].Style["color"] != "red" || items[0].Children[0].Label.TextValue() != "Typed" {
		t.Fatal("declaration must preserve the caller snapshot", items, err)
	}
	empty := Child(Item{Children: []Item{}}, templ.ComponentFunc(func(context.Context, io.Writer) error {
		t.Fatal("explicit empty typed children must override legacy content")
		return nil
	}))
	items, err = collectChildren(t.Context(), []templ.Component{empty}, templ.NopComponent)
	if err != nil || items[0].Children == nil || len(items[0].Children) != 0 {
		t.Fatal("explicit empty children must remain distinct from a leaf", items, err)
	}
}

func TestChildDeclarationsRejectOutsideUseAndOrdinaryHTML(t *testing.T) {
	for _, node := range []templ.Component{Child(Item{}), Fragment()} {
		var output bytes.Buffer
		if err := node.Render(t.Context(), &output); err == nil || !strings.Contains(err.Error(), "requires New") || output.Len() != 0 {
			t.Fatal("outside declaration must fail without HTML", output.String(), err)
		}
	}
	calls := 0
	raw := templ.ComponentFunc(func(_ context.Context, w io.Writer) error {
		calls++
		_, err := io.WriteString(w, "<b>not a declaration</b>")
		return err
	})
	if _, err := collectChildren(t.Context(), []templ.Component{raw}, templ.NopComponent); err == nil || calls != 0 {
		t.Fatal("ordinary explicit children must fail before rendering", calls, err)
	}
	if _, err := collectChildren(t.Context(), nil, raw); err == nil || calls != 1 {
		t.Fatal("ordinary templ HTML must fail after a single collection", calls, err)
	}
	failure := errors.New("parent declaration failed")
	if _, err := collectChildren(t.Context(), nil, templ.ComponentFunc(func(context.Context, io.Writer) error { return failure })); !errors.Is(err, failure) {
		t.Fatal("parent error must be preserved", err)
	}
	var absent *childDeclaration
	if items, err := collectChildren(t.Context(), []templ.Component{nil, absent, templ.NopComponent, Fragment()}, templ.NopComponent); err != nil || len(items) != 0 {
		t.Fatal("empty declarations must not create placeholder items", items, err)
	}
}

func renderMenuChildren(t *testing.T, component templ.Component) (string, error) {
	t.Helper()
	app, err := antgo.New(antgo.Options{})
	if err != nil {
		return "", err
	}
	page, err := app.Prepare(t.Context(), antgo.PageProps{}, component)
	if err != nil {
		return "", err
	}
	var output bytes.Buffer
	err = page.Body().Render(t.Context(), &output)
	return output.String(), err
}

func TestChildSSRCollectsParentOnceAndRendersEachLabelOnce(t *testing.T) {
	parentCalls, labelCalls := 0, 0
	label := content.View(templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		labelCalls++
		if childPresent(templ.GetChildren(ctx)) {
			t.Fatal("parent declarations leaked into the label context")
		}
		_, err := io.WriteString(w, "legacy actual label")
		return err
	}))
	slot := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		parentCalls++
		return Fragment(Child(Item{Key: key.String("sub"), Label: content.Text("Sub")}, Child(Item{Key: key.String("leaf"), Label: label}))).Render(ctx, w)
	})
	body, err := renderMenuChildren(t, templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		return New(Props{ID: "menu-children", Mode: Inline}).Render(templ.WithChildren(ctx, slot), w)
	}))
	if err != nil || parentCalls != 1 || labelCalls != 1 || !strings.Contains(body, "legacy actual label") || !strings.Contains(body, `data-antgo-menu-key="leaf"`) {
		t.Fatal("SSR must collect once and use the normal Menu content pipeline", parentCalls, labelCalls, body, err)
	}
}

func TestExplicitItemsIncludingEmptySkipLegacyContent(t *testing.T) {
	for _, items := range [][]Item{{}, {{Key: key.String("modern"), Label: content.Text("Modern")}}} {
		calls := 0
		legacy := templ.ComponentFunc(func(context.Context, io.Writer) error { calls++; return errors.New("legacy must not execute") })
		body, err := renderMenuChildren(t, templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
			return New(Props{ID: "menu-items", Items: items}, legacy).Render(templ.WithChildren(ctx, legacy), w)
		}))
		if err != nil || calls != 0 || strings.Contains(body, "legacy must not execute") {
			t.Fatal("modern Items must bypass every legacy input", calls, body, err)
		}
		if strings.Contains(body, "Modern") != (len(items) > 0) {
			t.Fatal("modern item content changed", body)
		}
	}
}
