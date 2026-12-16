package configuration

import (
	"github.com/haokejie/antgo-ui/internal/anchorcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/tooltipcontext"
	"github.com/haokejie/antgo-ui/theme"
	"strings"
	"testing"
)

func TestAnchorFragmentRestoresClonedFramesAndClearsAbsentOrigins(t *testing.T) {
	frame := func(owner string) *protocol.AnchorContext {
		return &protocol.AnchorContext{Owner: owner, Direction: "vertical", Semantics: protocol.SemanticState{Key: "static", ClassNames: map[string]string{"itemTitle": "title"}, Styles: []protocol.SemanticStyle{}}}
	}
	for _, providerAnchor := range []bool{false, true} {
		base := render.WithScope(t.Context(), render.NewScope())
		_, original, err := Initialize(base, theme.Config{}, protocol.ConfigSpec{})
		if err != nil {
			t.Fatal(err)
		}
		provider := &protocol.TooltipProviderContext{Theme: RootScope}
		if providerAnchor {
			provider.Anchor = frame("provider-anchor")
		}
		layouts := map[string]protocol.LayoutContext{"inside": {Anchor: frame("target-anchor"), TooltipUnique: "provider", TooltipProvider: provider}, "outside": {}}
		envelope := protocol.Envelope{Regions: map[string]int{"inside": 1, "outside": 1}, Context: &protocol.ThemeContext{Registry: original.registry.Stamp(), Origin: RootScope, Regions: map[string]string{"inside": RootScope, "outside": RootScope}, Layouts: layouts, Revisions: map[string]int{RootScope: 1}, Scopes: []protocol.ThemeDefinition{original.All()[0].Definition}}}
		request := render.WithScope(t.Context(), render.NewScope())
		restored, err := Restore(anchorcontext.With(request, frame("ancestor-anchor")), envelope)
		if err != nil {
			t.Fatal(err)
		}
		layouts["inside"].Anchor.Semantics.ClassNames["itemTitle"] = "mutated request"
		if providerAnchor {
			provider.Anchor.Owner = "mutated request"
		}
		inside, err := FragmentContext(restored, "inside")
		if err != nil {
			t.Fatal(err)
		}
		captured := anchorcontext.Current(inside)
		if captured == nil || captured.Owner != "target-anchor" || captured.Semantics.ClassNames["itemTitle"] != "title" {
			t.Fatal("target Anchor was not restored as a detached snapshot")
		}
		origin := anchorcontext.Current(tooltipcontext.Provider(inside))
		if providerAnchor && (origin == nil || origin.Owner != "provider-anchor") || !providerAnchor && origin != nil {
			t.Fatal("target Anchor leaked into provider origin")
		}
		outside, err := FragmentContext(inside, "outside")
		if err != nil {
			t.Fatal(err)
		}
		if anchorcontext.Current(outside) != nil || tooltipcontext.Current(outside) != "" {
			t.Fatal("Anchor or Provider leaked into independent Region")
		}
	}
}

func TestFragmentCanRebuildRestoredScopeOwnedByItsRegion(t *testing.T) {
	for _, owner := range []string{"target", "nested", "elsewhere"} {
		t.Run(owner, func(t *testing.T) {
			ctx := render.WithScope(t.Context(), render.NewScope())
			ctx, m, err := Initialize(ctx, theme.Config{}, protocol.ConfigSpec{})
			if err != nil {
				t.Fatal(err)
			}
			_, err = m.Register(render.WithRegion(ctx, owner), "local", theme.Config{Token: theme.Token{"fontSize": 19}}, protocol.ConfigSpec{}, true)
			if err != nil {
				t.Fatal(err)
			}
			record := m.records["local"]
			record.created = false
			m.records["local"] = record
			ctx = render.WithFragment(ctx, "target")
			ctx = render.WithRegion(ctx, "target")
			if owner == "nested" {
				ctx = render.WithRegion(ctx, "nested")
			}
			_, err = m.Register(ctx, "local", theme.Config{Token: theme.Token{"fontSize": 23}}, protocol.ConfigSpec{}, true)
			if owner == "elsewhere" {
				if err == nil || !strings.Contains(err.Error(), "duplicate scope") {
					t.Fatalf("unrelated live scope replaced: %v", err)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if len(m.order) != 2 || m.records["local"].result.Token["fontSize"] != float64(23) {
				t.Fatalf("scope was duplicated or not rebuilt: %#v", m.order)
			}
			_, err = m.Register(ctx, "local", theme.Config{}, protocol.ConfigSpec{})
			if err == nil {
				t.Fatal("a scope newly rendered in this response was reused")
			}
		})
	}
}
