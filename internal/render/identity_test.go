package render_test

import (
	"context"
	"github.com/a-h/templ"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/variantcontext"
	"github.com/haokejie/antgo-ui/key"
	"io"
	"strings"
	"testing"
)

func TestPresentationOriginKeepsCallsiteIdentityAndSharedCounter(t *testing.T) {
	base := context.Background()
	origin := variantcontext.With(render.WithTheme(render.WithFragment(render.WithRegion(base, "provider-region"), "old-fragment"), "provider-theme"), &protocol.FormVariantContext{Owner: "provider-form", Variant: "borderless"})
	callsite := variantcontext.With(render.WithFragment(render.WithRegion(base, "target-region"), "response-fragment"), &protocol.FormVariantContext{Owner: "trigger-form", Variant: "filled"})
	title := render.WithIdentityFrom(origin, callsite)
	if render.RegionID(title) != "target-region" || render.FragmentID(title) != "response-fragment" || variantcontext.Current(title).Owner != "provider-form" {
		t.Fatal("render identity replaced presentation origin")
	}
	if theme, err := render.ThemeID(title); err != nil || theme != "provider-theme" {
		t.Fatal(theme, err)
	}
	scope := render.NewScope()
	first, err := scope.InstanceID(title, "", "flex", key.Value{})
	if err != nil {
		t.Fatal(err)
	}
	second, err := scope.InstanceID(callsite, "", "flex", key.Value{})
	if err != nil || first == second {
		t.Fatalf("callsite counter copied instead of shared: %q %q %v", first, second, err)
	}
	cleared := render.WithIdentityFrom(origin, base)
	if render.RegionID(cleared) != "" || render.FragmentID(cleared) != "" || variantcontext.Current(cleared).Owner != "provider-form" {
		t.Fatal("nil callsite did not clear captured identity")
	}
	if _, err = scope.InstanceID(base, "", "flex", key.Value{}); err != nil {
		t.Fatal(err)
	}
	if _, err = scope.InstanceID(cleared, "", "flex", key.Value{}); err != nil {
		t.Fatal("cleared page counter is not shared", err)
	}
}

func TestForwardIdentityConsumesOnlyOneReservedSlot(t *testing.T) {
	scope := render.NewScope()
	ctx := render.WithScope(context.Background(), scope)
	consume := templ.ComponentFunc(func(ctx context.Context, _ io.Writer) error {
		_, err := scope.InstanceID(ctx, "trigger", "button", key.Value{})
		return err
	})
	if err := render.ForwardIdentity("trigger", consume).Render(ctx, io.Discard); err == nil || !strings.Contains(err.Error(), "unreserved") {
		t.Fatalf("unreserved trigger accepted: %v", err)
	}
	if err := scope.ClaimID("trigger"); err != nil {
		t.Fatal(err)
	}
	if err := render.ForwardIdentity("trigger", consume).Render(ctx, io.Discard); err != nil {
		t.Fatal(err)
	}
	if err := consume.Render(ctx, io.Discard); err == nil {
		t.Fatal("ordinary duplicate identity accepted")
	}
	twice := templ.ComponentFunc(func(ctx context.Context, w io.Writer) error {
		if err := consume.Render(ctx, w); err != nil {
			return err
		}
		return consume.Render(ctx, w)
	})
	if err := render.ForwardIdentity("trigger", twice).Render(ctx, io.Discard); err == nil || !strings.Contains(err.Error(), "duplicate forwarded") {
		t.Fatalf("forwarded identity consumed twice: %v", err)
	}
}
