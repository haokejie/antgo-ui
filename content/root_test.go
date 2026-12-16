package content_test

import (
	"bytes"
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/element"
	"io"
	"testing"
)

func TestNativeRootCapabilitiesAndPlainContentRemainDistinct(t *testing.T) {
	plain := content.Definition{Name: "go:item@1", Content: element.HTML("span")(nil, nil)}
	a, err := content.NewRegistry(plain)
	if err != nil {
		t.Fatal(err)
	}
	aRef, err := a.Ref(plain.Name)
	if err != nil {
		t.Fatal(err)
	}
	if err = a.ValidateRoot(aRef); err == nil {
		t.Fatal("opaque content acquired a root capability")
	}
	calls := 0
	root := func(attrs templ.Attributes, _ templ.Component) templ.Component {
		calls++
		attrs["data-rendered"] = "true"
		return element.HTML("span")(attrs, templ.ComponentFunc(func(ctx context.Context, w io.Writer) error { return templ.GetChildren(ctx).Render(ctx, w) }))
	}
	b, err := content.NewRegistry(content.Definition{Name: plain.Name, Root: root})
	if err != nil {
		t.Fatal(err)
	}
	if a.Stamp() == b.Stamp() {
		t.Fatal("root capability did not change identity")
	}
	ref, _ := b.Ref(plain.Name)
	if err = b.ValidateRoot(ref); err != nil {
		t.Fatal(err)
	}
	roots := b.Roots()
	roots[0] = "bad"
	if b.Roots()[0] != plain.Name {
		t.Fatal("mutable roots slice")
	}
	attrs := templ.Attributes{"id": "forwarded"}
	node, err := b.RenderRoot(ref, attrs)
	if err != nil {
		t.Fatal(err)
	}
	if _, ok := attrs["data-rendered"]; ok {
		t.Fatal("renderer mutated caller attributes")
	}
	leaked := 0
	ctx := templ.WithChildren(context.Background(), templ.ComponentFunc(func(context.Context, io.Writer) error { leaked++; return nil }))
	var out bytes.Buffer
	if err = node.Render(ctx, &out); err != nil {
		t.Fatal(err)
	}
	if calls != 1 || leaked != 0 || out.String() != `<span data-rendered="true" id="forwarded"></span>` {
		t.Fatal(calls, leaked, out.String())
	}
	normal, err := b.Resolve(ref)
	if err != nil {
		t.Fatal(err)
	}
	out.Reset()
	if err = normal.Render(ctx, &out); err != nil {
		t.Fatal(err)
	}
	if calls != 2 || leaked != 0 {
		t.Fatal(calls, leaked)
	}
	for _, definition := range []content.Definition{{Name: plain.Name}, {Name: plain.Name, Content: plain.Content, Root: root}} {
		if _, err = content.NewRegistry(definition); err == nil {
			t.Fatal("ambiguous/missing native root")
		}
	}
}
