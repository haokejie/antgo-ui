package configuration

import (
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"testing"
)

func TestColorPickerDefaultsKeepArrowPresenceAndContainerStyles(t *testing.T) {
	input := &ColorPickerConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"popup": "menu", "popup.container": "panel"}, Styles: semantic.Styles{"popup": {"color": "red"}, "popupOverlayInner": {"width": "500px"}, "popup.container": {"padding": "9px"}}}, Arrow: option.Some(false), PointAtCenter: option.Some(true)}
	wire, err := EncodeColorPicker(input)
	if err != nil {
		t.Fatal(err)
	}
	input.ClassNames["popup"] = "changed"
	input.Styles["popup"]["color"] = "blue"
	input.Styles["popupOverlayInner"]["width"] = "100px"
	decoded := DecodeColorPicker(wire)
	if decoded.ClassNames["popup.root"] != "menu" || decoded.Styles["popup.root"]["color"] != "red" || decoded.Styles["popupOverlayInner"]["width"] != "500px" || decoded.Styles["popup.container"]["padding"] != "9px" || decoded.ClassNames["popup.container"] != "panel" {
		t.Fatalf("Provider popup alias, container or legacy style lost its snapshot: %+v", decoded)
	}
	if arrow, ok := decoded.Arrow.Get(); !ok || arrow {
		t.Fatal("explicit false arrow was lost")
	}
	if center, ok := decoded.PointAtCenter.Get(); !ok || !center {
		t.Fatal("pointAtCenter was lost")
	}
}

func TestColorPickerProviderObjectReplacesTheWholeParent(t *testing.T) {
	wire, err := EncodeColorPicker(&ColorPickerConfig{Config: semantic.Config{Class: "parent"}, Arrow: option.Some(false)})
	if err != nil {
		t.Fatal(err)
	}
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, manager, err := Initialize(ctx, theme.Config{}, protocol.ConfigSpec{ColorPicker: wire})
	if err != nil {
		t.Fatal(err)
	}
	empty, err := EncodeColorPicker(&ColorPickerConfig{})
	if err != nil {
		t.Fatal(err)
	}
	child, err := manager.Register(ctx, "color-child", theme.Config{}, protocol.ConfigSpec{ColorPicker: empty})
	if err != nil {
		t.Fatal(err)
	}
	settings, err := CurrentSettings(child)
	if err != nil || settings.ColorPicker == nil || settings.ColorPicker.Arrow != nil || settings.ColorPicker.Semantic.Class != "" {
		t.Fatalf("empty ColorPicker object inherited parent fields: %+v %v", settings.ColorPicker, err)
	}
	parent, err := CurrentSettings(ctx)
	if err != nil || parent.ColorPicker.Semantic.Class != "parent" || parent.ColorPicker.Arrow == nil || *parent.ColorPicker.Arrow {
		t.Fatal("child changed parent defaults", err)
	}
}

func TestColorPickerDefaultsRejectUnknownPartsAndNullArrow(t *testing.T) {
	for _, input := range []*ColorPickerConfig{
		{Config: semantic.Config{ClassNames: semantic.ClassNames{"popup": "a", "popup.root": "b"}}},
		{Config: semantic.Config{Styles: semantic.Styles{"wrong": {"color": "red"}}}},
		{Config: semantic.Config{ClassNames: semantic.ClassNames{"popupOverlayInner": "unsupported-class"}}},
		{Arrow: option.Null[bool]()},
	} {
		if _, err := EncodeColorPicker(input); err == nil {
			t.Fatal("invalid ColorPicker defaults accepted", input)
		}
	}
}
