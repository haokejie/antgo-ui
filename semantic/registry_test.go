package semantic_test

import (
	"github.com/haokejie/antgo-ui/semantic"
	"sync"
	"testing"
)

func TestRegistryNamesVersionsAndCapabilities(t *testing.T) {
	resolve := func(semantic.Info) semantic.Slots { return semantic.Slots{} }
	for _, definitions := range [][]semantic.Definition{
		{{Name: "missing-version", Component: "Switch", Resolve: resolve}},
		{{Name: "go:test@1", Component: "switch", Resolve: resolve}},
		{{Name: "go:test@1", Component: "Switch"}},
		{{Name: "go:test@1", Component: "Switch", Resolve: resolve}, {Name: "go:test@1", Component: "Switch", Resolve: resolve}},
	} {
		if _, err := semantic.NewRegistry(definitions...); err == nil {
			t.Fatal("accepted invalid definition")
		}
	}
	a, err := semantic.NewRegistry(semantic.Definition{Name: "go:b@1", Component: "Switch", Resolve: resolve}, semantic.Definition{Name: "go:a@1", Component: "Button", Resolve: resolve})
	if err != nil {
		t.Fatal(err)
	}
	b, err := semantic.NewRegistry(semantic.Definition{Name: "go:a@1", Component: "Button", Resolve: resolve}, semantic.Definition{Name: "go:b@1", Component: "Switch", Resolve: resolve})
	if err != nil {
		t.Fatal(err)
	}
	if a.Stamp() != b.Stamp() {
		t.Fatal("definition order changed identity")
	}
	ref, err := a.Ref("go:b@1")
	if err != nil {
		t.Fatal(err)
	}
	if err := b.Validate(ref, "Switch"); err != nil {
		t.Fatal(err)
	}
	if err := a.Validate(ref, "Button"); err == nil {
		t.Fatal("accepted wrong component")
	}
	ref.Registry = "wrong"
	if err := a.Validate(ref, "Switch"); err == nil {
		t.Fatal("accepted wrong registry")
	}
	if _, err := a.Ref("go:missing@1"); err == nil {
		t.Fatal("accepted missing resolver")
	}
	descriptors := a.Definitions()
	descriptors[0].Name = "changed"
	if a.Definitions()[0].Name != "go:a@1" {
		t.Fatal("registry exposes mutable definitions")
	}
}
func TestResolverReturnsIndependentSnapshotsUnderConcurrency(t *testing.T) {
	shared := semantic.Slots{ClassNames: semantic.ClassNames{"root": "original"}, Styles: semantic.Styles{"root": {"color": "red"}}}
	r, err := semantic.NewRegistry(semantic.Definition{Name: "go:shared@1", Component: "Switch", Resolve: func(semantic.Info) semantic.Slots { return shared }})
	if err != nil {
		t.Fatal(err)
	}
	ref, err := r.Ref("go:shared@1")
	if err != nil {
		t.Fatal(err)
	}
	var workers sync.WaitGroup
	for range 8 {
		workers.Go(func() {
			result, err := r.Resolve(ref, semantic.Info{})
			if err != nil {
				t.Error(err)
				return
			}
			result.ClassNames["root"] = "local"
			result.Styles["root"]["color"] = "blue"
		})
	}
	workers.Wait()
	if shared.ClassNames["root"] != "original" || shared.Styles["root"]["color"] != "red" {
		t.Fatal("resolver output leaked mutable maps")
	}
}
