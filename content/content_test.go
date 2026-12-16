package content_test

import (
	"encoding/json"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/content"
	"math"
	"testing"
)

func TestNodePresenceAndWire(t *testing.T) {
	r, err := content.NewRegistry(content.Definition{Name: "go:picture@1", Content: antgo.Text("picture")})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := r.Ref("go:picture@1")
	if err != nil {
		t.Fatal(err)
	}
	for _, row := range []struct {
		n               content.Node
		set, renderable bool
	}{{content.Node{}, false, false}, {content.Null(), true, false}, {content.Bool(false), true, false}, {content.Bool(true), true, true}, {content.Number(0), true, true}, {content.Text(""), true, false}, {content.Text("0"), true, true}, {content.Use(ref), true, true}, {content.Builtin("empty.simple"), true, true}} {
		data, err := json.Marshal(row.n)
		if err != nil {
			t.Fatal(err)
		}
		var next content.Node
		if err = json.Unmarshal(data, &next); err != nil {
			t.Fatal(err)
		}
		if next.Kind() != row.n.Kind() || next.IsSet() != row.set || next.Renderable() != row.renderable {
			t.Fatal(string(data), next)
		}
	}
	for _, n := range []content.Node{content.Number(math.NaN()), content.Number(math.Inf(1)), content.Number(1e16), content.View(antgo.Text("local")), content.Use(content.Ref{}), content.Builtin("other")} {
		if _, err = json.Marshal(n); err == nil {
			t.Fatalf("accepted %v", n)
		}
	}
	original := content.Text("keep")
	for _, bad := range []string{`{"kind":"number"}`, `{"kind":"text","text":"a","boolean":false}`, `{"kind":"null","text":"a"}`, `{"kind":"ref","ref":{"name":"x","registry":"x"}}`, `{"kind":"builtin","text":"wrong"}`, `{"kind":"view"}`, `{"kind":"undefined","extra":1}`} {
		next := original
		if err = json.Unmarshal([]byte(bad), &next); err == nil || next.TextValue() != "keep" {
			t.Fatal(bad, err, next)
		}
	}
}
func TestRegistryIdentityOwnership(t *testing.T) {
	a, _ := content.NewRegistry(content.Definition{Name: "go:a@1", Content: antgo.Text("a")}, content.Definition{Name: "go:b@1", Content: antgo.Text("b")})
	b, _ := content.NewRegistry(content.Definition{Name: "go:b@1", Content: antgo.Text("b")}, content.Definition{Name: "go:a@1", Content: antgo.Text("a")})
	if a.Stamp() != b.Stamp() {
		t.Fatal("order-dependent stamp")
	}
	names := a.Names()
	names[0] = "changed"
	ref, err := a.Ref("go:a@1")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = b.Resolve(ref); err != nil {
		t.Fatal(err)
	}
	c, _ := content.NewRegistry(content.Definition{Name: "go:a@2", Content: antgo.Text("a")})
	for _, r := range []*content.Registry{nil, c} {
		if _, err = r.Resolve(ref); err == nil {
			t.Fatal("cross-registry accepted")
		}
	}
	for _, defs := range [][]content.Definition{{{Name: "bad", Content: antgo.Text("a")}}, {{Name: "go:a@1"}}, {{Name: "go:a@1", Content: antgo.Text("a")}, {Name: "go:a@1", Content: antgo.Text("b")}}} {
		if _, err = content.NewRegistry(defs...); err == nil {
			t.Fatal(defs)
		}
	}
}
