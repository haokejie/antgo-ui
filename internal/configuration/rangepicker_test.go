package configuration

import (
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"testing"
)

func TestRangePickerContextKeepsItsOwnDefaultsAndWholeObjectReplacement(t *testing.T) {
	defaults := &RangePickerConfig{Class: "range", Style: semantic.Style{"width": "320px"}, Variant: "filled", Separator: content.Text("through")}
	wire, err := EncodeRangePicker(defaults)
	if err != nil {
		t.Fatal(err)
	}
	defaults.Style["width"] = "1px"
	if wire.Style["width"] != "320px" {
		t.Fatal("mutable caller style escaped into the wire")
	}
	dateDefaults, err := EncodeDatePicker(&DatePickerConfig{Variant: "underlined"})
	if err != nil {
		t.Fatal(err)
	}
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, manager, err := Initialize(ctx, theme.Config{}, protocol.ConfigSpec{RangePicker: wire, DatePicker: dateDefaults})
	if err != nil {
		t.Fatal(err)
	}
	empty, err := EncodeRangePicker(&RangePickerConfig{})
	if err != nil {
		t.Fatal(err)
	}
	child, err := manager.Register(ctx, "range-child", theme.Config{}, protocol.ConfigSpec{RangePicker: empty})
	if err != nil {
		t.Fatal(err)
	}
	settings, err := CurrentSettings(child)
	if err != nil || settings.RangePicker == nil || settings.RangePicker.Class != "" || settings.RangePicker.Variant != "" || len(settings.RangePicker.Style) != 0 || settings.RangePicker.Separator != nil || settings.DatePicker.Variant != "underlined" {
		t.Fatal("RangePicker inherited a replaced object or changed DatePicker defaults", settings.RangePicker, err)
	}
	parent, err := CurrentSettings(ctx)
	if err != nil || parent.RangePicker.Class != "range" || parent.RangePicker.Style["width"] != "320px" {
		t.Fatal("child mutated its parent", err)
	}
}

func TestRangePickerDefaultsValidateStylesVariantAndSeparatorBeforeUse(t *testing.T) {
	for _, defaults := range []*RangePickerConfig{
		{Variant: "unknown"},
		{Style: semantic.Style{"marginLeft": "3px"}},
	} {
		if _, err := EncodeRangePicker(defaults); err == nil {
			t.Fatal("invalid range defaults accepted", defaults)
		}
	}
	if wire, err := EncodeRangePicker(nil); err != nil || wire != nil {
		t.Fatal("absent RangePicker was not retained", err)
	}
}
