package configuration

import (
	"github.com/haokejie/antgo-ui/internal/anchorcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/tooltipcontext"
	"github.com/haokejie/antgo-ui/theme"
	"testing"
)

func TestStaticRootContextClearsLocalIdentityAndLayout(t *testing.T) {
	for _, unique := range []bool{false, true} {
		ctx := render.WithScope(t.Context(), render.NewScope())
		ctx, manager, err := Initialize(ctx, theme.Config{}, protocol.ConfigSpec{
			Tooltip: &protocol.TooltipDefaults{Unique: &unique, Semantic: protocol.SemanticDefaults{Style: map[string]string{}, ClassNames: map[string]string{}, Styles: []protocol.SemanticStyle{}}},
		})
		if err != nil {
			t.Fatal(err)
		}
		ctx, err = manager.Register(ctx, "local", theme.Config{Token: theme.Token{"fontSize": 21}}, protocol.ConfigSpec{})
		if err != nil {
			t.Fatal(err)
		}
		ctx = render.WithRegion(render.WithFragment(ctx, "local-region"), "local-region")
		ctx = anchorcontext.With(ctx, &protocol.AnchorContext{Owner: "local-anchor"})
		ctx = tooltipcontext.With(ctx, "local-tooltip")
		root, err := RootContext(ctx)
		if err != nil {
			t.Fatal(err)
		}
		id, err := render.ThemeID(root)
		if err != nil || id != RootScope || render.RegionID(root) != "" || render.FragmentID(root) != "" || anchorcontext.Current(root) != nil {
			t.Fatalf("root service retained local context: %q, %v", id, err)
		}
		wantGroup := ""
		if unique {
			wantGroup = "config:" + RootScope
		}
		if tooltipcontext.Current(root) != wantGroup {
			t.Fatal("root Tooltip provider was not restored")
		}
		provider := tooltipcontext.Provider(root)
		providerTheme, _ := render.ThemeID(provider)
		if providerTheme != RootScope || anchorcontext.Current(provider) != nil {
			t.Fatal("root Tooltip provider retained local presentation")
		}
		if current, _ := From(root); current != manager {
			t.Fatal("root service lost request configuration manager")
		}
	}
}
