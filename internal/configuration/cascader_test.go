package configuration

import (
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"testing"
)

func TestCascaderDefaultsKeepCanonicalPartsAndReplaceWholeObject(t *testing.T) {
	input := &CascaderConfig{Config: semantic.Config{Class: "parent", ClassNames: semantic.ClassNames{"popup": "menu"}, Styles: semantic.Styles{"popup.root": {"color": "red"}}}, Variant: "filled", ClearIcon: content.Null()}
	wire, err := EncodeCascader(input)
	if err != nil {
		t.Fatal(err)
	}
	input.ClassNames["popup"] = "changed"
	input.Styles["popup.root"]["color"] = "blue"
	decoded, err := DecodeCascader(wire)
	if err != nil {
		t.Fatal(err)
	}
	if decoded.ClassNames["popup.root"] != "menu" || decoded.Styles["popup.root"]["color"] != "red" || decoded.ClearIcon.Kind() != "null" {
		t.Fatal("Cascader default snapshot changed")
	}
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, m, err := Initialize(ctx, theme.Config{}, protocol.ConfigSpec{Cascader: wire})
	if err != nil {
		t.Fatal(err)
	}
	empty, err := EncodeCascader(&CascaderConfig{})
	if err != nil {
		t.Fatal(err)
	}
	child, err := m.Register(ctx, "cascader-child", theme.Config{}, protocol.ConfigSpec{Cascader: empty})
	if err != nil {
		t.Fatal(err)
	}
	settings, err := CurrentSettings(child)
	if err != nil {
		t.Fatal(err)
	}
	if settings.Cascader == nil || settings.Cascader.Variant != "" || settings.Cascader.Semantic.Class != "" || settings.Cascader.ClearIcon != nil {
		t.Fatal("empty Cascader object inherited parent defaults")
	}
	parent, err := CurrentSettings(ctx)
	if err != nil || parent.Cascader.Variant != "filled" {
		t.Fatal("child changed parent defaults", err)
	}
}
func TestCascaderRejectsBarePopupStyleAndSelectOnlyParts(t *testing.T) {
	for _, config := range []*CascaderConfig{
		{Config: semantic.Config{Styles: semantic.Styles{"popup": {"color": "red"}}}},
		{Config: semantic.Config{ClassNames: semantic.ClassNames{"clear": "wrong"}}},
		{Config: semantic.Config{ClassNames: semantic.ClassNames{"popup": "a", "popup.root": "b"}}},
		{Variant: "invalid"},
	} {
		if _, err := EncodeCascader(config); err == nil {
			t.Fatal("invalid Cascader defaults accepted")
		}
	}
}
