package input_test

import (
	"context"
	antgo "github.com/haokejie/antgo-ui"
	"github.com/haokejie/antgo-ui/components/input"
	"github.com/haokejie/antgo-ui/config"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/semantic"
	"math"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func TestTextAreaUsesNativeMultilineContentWithoutAutosizeAffix(t *testing.T) {
	body, wire, err := prepare(t, antgo.Options{}, config.Props{}, input.TextArea(input.TextAreaProps{ID: "area", DefaultValue: option.Some("\n<&\r\nline"), Rows: option.Some(4), Cols: option.Some(12), AutoSize: input.AutoSizeOptions{MinRows: option.Some(1.5), MaxRows: option.Some(2.5)}}))
	if err != nil {
		t.Fatal(err)
	}
	if wire.TextArea == nil || !wire.TextArea.AutoSize || wire.Affix || !strings.Contains(body, "<textarea ") || !strings.Contains(body, `rows="4"`) || !strings.Contains(body, `cols="12"`) || !strings.Contains(body, ">\n\n&lt;&amp;\nline</textarea>") || strings.Contains(body, `<input `) || strings.Contains(body, ` type="`) || strings.Contains(body, ` value="`) {
		t.Fatal(body, wire)
	}
}

func TestTextAreaDefaultsAreIndependentAndResolverRetainsRawProps(t *testing.T) {
	calls := 0
	attrs := templ.Attributes{"aria-label": "raw area"}
	component := input.TextArea(input.TextAreaProps{ID: "area", Attrs: attrs, Rows: option.Some(3), Cols: option.Some(12), ResolveSemantic: func(info semantic.Info) semantic.Slots {
		p := info.Props.(input.TextAreaProps)
		calls++
		if p.Size != "" || p.Variant != "" || p.Disabled.IsSet() || p.Attrs["rows"] != nil || p.Attrs["cols"] != nil || p.Rows.Or(0) != 3 || p.Attrs["aria-label"] != "raw area" {
			t.Fatal(p)
		}
		p.Attrs["aria-label"] = "mutated callback copy"
		return semantic.Slots{ClassNames: semantic.ClassNames{"textarea": "local-area"}}
	}})
	root := config.Props{ComponentDisabled: option.Some(true), ComponentSize: config.Large, Variant: config.Filled, Input: &config.InputConfig{Config: semantic.Config{Class: "input-only"}, AllowClear: true}, TextArea: &config.TextAreaConfig{Config: semantic.Config{ClassNames: semantic.ClassNames{"root": "area-only"}}}}
	for range 2 {
		body, wire, err := prepare(t, antgo.Options{}, root, component)
		if err != nil || wire.Affix || !strings.Contains(body, "area-only") || !strings.Contains(body, "local-area") || strings.Contains(body, "input-only") || strings.Contains(body, "mutated callback copy") || attrs["rows"] != nil {
			t.Fatal(err, body, wire, attrs)
		}
	}
	if calls != 2 {
		t.Fatal("raw resolver should receive one immutable snapshot per render", calls)
	}
}

func TestTextAreaAutosizePreservesFiniteRowsAndRejectsInvalidDeclarations(t *testing.T) {
	for _, rows := range []input.AutoSizeOptions{{}, {MinRows: option.Some(0.0), MaxRows: option.Some(0.0)}, {MinRows: option.Some(4.0), MaxRows: option.Some(2.0)}, {MinRows: option.Some(-1.5)}} {
		_, wire, err := prepare(t, antgo.Options{}, config.Props{}, input.TextArea(input.TextAreaProps{AutoSize: rows}))
		if err != nil || !wire.TextArea.AutoSize {
			t.Fatal(rows, err, wire)
		}
	}
	for _, props := range []input.TextAreaProps{{AutoSize: 3}, {AutoSize: input.AutoSizeOptions{MinRows: option.Null[float64]()}}, {AutoSize: input.AutoSizeOptions{MaxRows: option.Some(math.Inf(1))}}, {Rows: option.Null[int]()}, {Rows: option.Some(0), Attrs: templ.Attributes{"ROWS": "2"}}} {
		app, _ := antgo.New(antgo.Options{})
		if _, err := app.Prepare(context.Background(), antgo.PageProps{}, input.TextArea(props)); err == nil {
			t.Fatal("invalid TextArea declaration accepted", props)
		}
	}
}

func TestTextAreaCountShowAndLegacyClassesRemainDistinct(t *testing.T) {
	for _, legacy := range []bool{false, true} {
		body, wire, err := prepare(t, antgo.Options{}, config.Props{}, input.TextArea(input.TextAreaProps{DefaultValue: option.Some("A😀B"), ShowCount: legacy, Count: &input.CountConfig{Show: true}}))
		if err != nil || !wire.Affix || !wire.ShowCount || !wire.TextArea.CountClass || wire.TextArea.LegacyShowCount != legacy || !strings.Contains(body, `data-count="4"`) || !strings.Contains(body, `-data-count`) {
			t.Fatal(err, body, wire)
		}
	}
}
