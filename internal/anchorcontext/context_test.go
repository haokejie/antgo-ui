package anchorcontext_test

import (
	"testing"

	"github.com/haokejie/antgo-ui/internal/anchorcontext"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/internal/tooltipcontext"
)

func fixture() *anchorcontext.Frame {
	return &anchorcontext.Frame{Owner: "anchor-owner", Direction: "horizontal", Semantics: protocol.SemanticState{Key: "static", ClassNames: map[string]string{"itemTitle": "title-class"}, Styles: []protocol.SemanticStyle{{Part: "itemTitle", Properties: map[string]string{"font-size": "18px", "font": "12px serif"}, Order: []string{"font-size", "font"}, NumberProperties: []string{"font-size"}}}}}
}

func assertFrame(t *testing.T, frame *anchorcontext.Frame) {
	t.Helper()
	if frame == nil || frame.Owner != "anchor-owner" || frame.Semantics.ClassNames["itemTitle"] != "title-class" || frame.Semantics.Styles[0].Properties["font-size"] != "18px" || frame.Semantics.Styles[0].Order[0] != "font-size" || frame.Semantics.Styles[0].NumberProperties[0] != "font-size" {
		t.Fatal("mutable Anchor presentation escaped its snapshot")
	}
}

func TestAnchorContextAndTooltipMetadataDeepCloneAndClear(t *testing.T) {
	frame := fixture()
	ctx := anchorcontext.With(t.Context(), frame)
	frame.Owner, frame.Semantics.ClassNames["itemTitle"], frame.Semantics.Styles[0].Properties["font-size"] = "changed", "changed", "99px"
	frame.Semantics.Styles[0].Order[0], frame.Semantics.Styles[0].NumberProperties[0] = "changed", "changed"
	assertFrame(t, anchorcontext.Current(ctx))
	returned := anchorcontext.Current(ctx)
	returned.Semantics.ClassNames["itemTitle"] = "changed"
	assertFrame(t, anchorcontext.Current(ctx))
	if anchorcontext.Current(anchorcontext.Clear(ctx)) != nil || anchorcontext.Current(anchorcontext.With(ctx, nil)) != nil {
		t.Fatal("nil context did not explicitly clear its ancestor")
	}
	metadata := protocol.TooltipProviderContext{Theme: "theme", Anchor: fixture()}
	tooltip := tooltipcontext.WithProvider(ctx, "group", ctx, metadata)
	metadata.Anchor.Semantics.Styles[0].Order[0] = "changed"
	assertFrame(t, tooltipcontext.Metadata(tooltip).Anchor)
	copy := tooltipcontext.Metadata(tooltip)
	copy.Anchor.Semantics.Styles[0].Properties["font-size"] = "changed"
	assertFrame(t, tooltipcontext.Metadata(tooltip).Anchor)
	assertFrame(t, anchorcontext.Current(tooltipcontext.Provider(tooltip)))
}

func TestCaptureValidatesAnchorBeforeSerializingRegionAndProvider(t *testing.T) {
	ctx := anchorcontext.With(render.WithTheme(t.Context(), "theme"), fixture())
	_, raw, err := render.RegionContext(ctx)
	if err != nil {
		t.Fatal(err)
	}
	layout, err := protocol.Decode[protocol.LayoutContext]("LayoutContext", []byte(raw))
	if err != nil {
		t.Fatal(err)
	}
	assertFrame(t, layout.Anchor)
	provider, err := render.TooltipProviderContext(ctx)
	if err != nil {
		t.Fatal(err)
	}
	assertFrame(t, provider.Anchor)
	provider.Anchor.Owner = ""
	if _, _, err = render.RegionContext(tooltipcontext.WithProvider(ctx, "group", ctx, provider)); err == nil {
		t.Fatal("invalid tooltip origin Anchor was captured")
	}
	for _, mutate := range []func(*anchorcontext.Frame){
		func(frame *anchorcontext.Frame) { frame.Owner = "" },
		func(frame *anchorcontext.Frame) { frame.Direction = "invalid" },
		func(frame *anchorcontext.Frame) { frame.Semantics.ClassNames["itemIcon"] = "invalid" },
		func(frame *anchorcontext.Frame) { frame.Semantics.Key = "invalid" },
	} {
		frame := fixture()
		mutate(frame)
		invalid := anchorcontext.With(ctx, frame)
		if _, _, err := render.RegionContext(invalid); err == nil {
			t.Fatal("invalid Anchor Region accepted")
		}
		if _, err := render.TooltipProviderContext(invalid); err == nil {
			t.Fatal("invalid Anchor Provider accepted")
		}
	}
}
