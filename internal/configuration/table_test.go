package configuration

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/internal/render"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"github.com/haokejie/antgo-ui/theme"
	"testing"
)

func TestTableDefaultsCanonicalPartsAndNestedReplacement(t *testing.T) {
	input := &TableConfig{Config: semantic.Config{Class: "outer", Style: semantic.Style{"width": "600px"}, ClassNames: semantic.ClassNames{"header": "heading"}, Styles: semantic.Styles{"body": {"color": "red"}}}, RowKey: "id"}
	wire, err := EncodeTable(input)
	if err != nil {
		t.Fatal(err)
	}
	input.ClassNames["header"] = "changed"
	input.Styles["body"]["color"] = "blue"
	decoded, err := DecodeTable(wire)
	if err != nil {
		t.Fatal(err)
	}
	if decoded.RowKey != "id" || decoded.ClassNames["header.wrapper"] != "heading" || decoded.Styles["body.wrapper"]["color"] != "red" {
		t.Fatal("canonical defaults did not preserve the declaration snapshot", decoded)
	}
	ctx := render.WithScope(t.Context(), render.NewScope())
	ctx, manager, err := Initialize(ctx, theme.Config{}, protocol.ConfigSpec{Table: wire})
	if err != nil {
		t.Fatal(err)
	}
	empty, err := EncodeTable(&TableConfig{})
	if err != nil {
		t.Fatal(err)
	}
	child, err := manager.Register(ctx, "table-child", theme.Config{}, protocol.ConfigSpec{Table: empty})
	if err != nil {
		t.Fatal(err)
	}
	settings, err := CurrentSettings(child)
	if err != nil || settings.Table == nil || settings.Table.RowKey != "" || settings.Table.Semantic.Class != "" || len(settings.Table.Semantic.ClassNames) != 0 {
		t.Fatal("an explicit child Table object inherited replaced parent fields", settings.Table, err)
	}
	parent, err := CurrentSettings(ctx)
	if err != nil || parent.Table.RowKey != "id" || parent.Table.Semantic.Class != "outer" {
		t.Fatal("child mutated parent defaults", err)
	}
}

func TestTableScrollRetainsEmptyObjectZeroAndFalsePresence(t *testing.T) {
	for _, input := range []*TableScrollConfig{{}, {X: 0.0, Y: "", ScrollToFirstRowOnChange: option.Some(false)}, {X: true, Y: "40vh"}} {
		wire, err := EncodeTableScroll(input)
		if err != nil || wire == nil {
			t.Fatal("present scroll became absent", err)
		}
		decoded, err := DecodeTableScroll(wire)
		if err != nil || decoded == nil {
			t.Fatal("scroll round trip failed", err)
		}
		if input.ScrollToFirstRowOnChange.IsSet() {
			value, ok := decoded.ScrollToFirstRowOnChange.Get()
			if !ok || value || decoded.X != 0.0 || decoded.Y != "" {
				t.Fatal("zero, empty string or explicit false was lost", decoded)
			}
		}
	}
	if wire, err := EncodeTableScroll(nil); err != nil || wire != nil {
		t.Fatal("absent scroll became a present object", err)
	}
	for _, input := range []*TableScrollConfig{{X: false}, {Y: true}, {X: json.RawMessage("null")}, {Y: []int{1}}} {
		if _, err := EncodeTableScroll(input); err == nil {
			t.Fatal("unsupported scroll axis accepted", input)
		}
	}
}

func TestTableDefaultsRejectUnknownOrConflictingParts(t *testing.T) {
	for _, config := range []semantic.Config{
		{ClassNames: semantic.ClassNames{"unknown": "x"}},
		{ClassNames: semantic.ClassNames{"header": "a", "header.wrapper": "b"}},
		{Styles: semantic.Styles{"pagination": {"color": "red"}, "pagination.root": {"color": "blue"}}},
		{Style: semantic.Style{"marginLeft": "1px"}},
	} {
		if _, err := EncodeTable(&TableConfig{Config: config}); err == nil {
			t.Fatal("invalid Table defaults accepted", config)
		}
	}
}
