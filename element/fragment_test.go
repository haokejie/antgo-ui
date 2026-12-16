package element_test

import (
	"bytes"
	"context"
	"io"
	"strings"
	"testing"

	"github.com/a-h/templ"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/element"
)

func TestFragmentForwardsAttributesAndRendersEachChildOnce(t *testing.T) {
	calls := 0
	first := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		calls++
		return antgo.Text("A<B").Render(ctx, w)
	})
	attrs := templ.Attributes{"id": "indicator"}
	nodes := []templ.Component{first, element.HTML("strong")(nil, antgo.Text("3"))}
	render := element.Fragment(nodes...)
	nodes[0] = templ.NopComponent
	group := render(attrs, antgo.Text("!"))
	if _, ok := attrs["data-antgo-render-fragment"]; ok {
		t.Fatal("mutated caller attributes")
	}
	attrs["id"] = "changed"
	var out bytes.Buffer
	if err := group.Render(t.Context(), &out); err != nil {
		t.Fatal(err)
	}
	result := out.String()
	if calls != 1 || !strings.Contains(result, `id="indicator"`) || !strings.Contains(result, `data-antgo-render-fragment="true"`) || !strings.HasSuffix(result, `A&lt;B<strong>3</strong>!</span>`) {
		t.Fatalf("unexpected fragment %s, calls %d", result, calls)
	}
}
