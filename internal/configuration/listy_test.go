package configuration

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"testing"
)

func TestListyProviderKeepsThreePartsAndReplacesWholeDefaults(t *testing.T) {
	input := &semantic.Config{Class: "parent", ClassNames: semantic.ClassNames{"root": "list", "item": "row", "groupHeader": "group"}, Styles: semantic.Styles{"groupHeader": {"color": "red"}}}
	wire, err := EncodeProps(Props{Listy: input, Virtual: option.Some(false)})
	if err != nil {
		t.Fatal(err)
	}
	input.ClassNames["groupHeader"] = "changed"
	input.Styles["groupHeader"]["color"] = "blue"
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, manager, err := Initialize(ctx, theme.Config{}, wire)
	if err != nil {
		t.Fatal(err)
	}
	initial, err := CurrentSettings(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if initial.Listy == nil || initial.Listy.ClassNames["groupHeader"] != "group" || initial.Listy.Styles[0].Properties["color"] != "red" {
		t.Fatal("Listy defaults did not keep the encoded snapshot")
	}
	empty, err := EncodeProps(Props{Listy: &semantic.Config{}})
	if err != nil {
		t.Fatal(err)
	}
	child, err := manager.Register(ctx, "listy-child", theme.Config{}, empty)
	if err != nil {
		t.Fatal(err)
	}
	local, err := CurrentSettings(child)
	if err != nil {
		t.Fatal(err)
	}
	if local.Listy == nil || local.Listy.Class != "" || len(local.Listy.ClassNames) != 0 || len(local.Listy.Styles) != 0 {
		t.Fatal("empty Listy object did not replace parent defaults")
	}
	if local.Virtual == nil || *local.Virtual {
		t.Fatal("Listy object changed the separate global Virtual setting")
	}
	parent, err := CurrentSettings(ctx)
	if err != nil || parent.Listy.Class != "parent" {
		t.Fatal("child changed parent Listy defaults", err)
	}
}

func TestListyProviderRejectsUnknownSemanticParts(t *testing.T) {
	for _, defaults := range []*protocol.SemanticDefaults{
		{ClassNames: map[string]string{"group": "wrong"}},
		{Styles: []protocol.SemanticStyle{{Part: "header", Properties: map[string]string{"color": "red"}}}},
	} {
		ctx := render.WithScope(t.Context(), render.NewScope())
		if _, _, err := Initialize(ctx, theme.Config{}, protocol.ConfigSpec{Listy: defaults}); err == nil {
			t.Fatal("unknown Listy semantic part accepted")
		}
	}
}
