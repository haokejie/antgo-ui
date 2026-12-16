package selecteval

import (
	"context"
	"encoding/json"
	"fmt"
	"github.com/dop251/goja"
	"github.com/haokejie/antgo-ui/internal/jsjson"
	"github.com/haokejie/antgo-ui/value"
	"slices"
	"testing"
)

func jsonCodeUnits(t *testing.T, v goja.Value) []uint16 {
	t.Helper()
	text, ok := v.(goja.String)
	if !ok {
		t.Fatalf("expected native JS string, got %T", v)
	}
	units := make([]uint16, text.Length())
	for i := range units {
		units[i] = text.CharAt(i)
	}
	return units
}

func TestPreparePreservesUTF16AcrossRealInputAndOutput(t *testing.T) {
	for _, tc := range []struct {
		name, options, codec, stored, labelProp string
		labelled                                bool
		units                                   []uint16
	}{
		{"option-high", `[{"value":"a","label":"\ud800"}]`, `{"kind":"string"}`, `"a"`, "", false, []uint16{0xd800}},
		{"option-low", `[{"value":"a","label":"\udc00"}]`, `{"kind":"string"}`, `"a"`, "", false, []uint16{0xdc00}},
		{"option-pair", `[{"value":"a","label":"\ud83d\ude00"}]`, `{"kind":"string"}`, `"a"`, "", false, []uint16{0xd83d, 0xde00}},
		{"option-replacement", `[{"value":"a","label":"�"}]`, `{"kind":"string"}`, `"a"`, "", false, []uint16{0xfffd}},
		{"mapped-label-property", `[{"value":"a","label":"ordinary","custom":"\udc00"}]`, `{"kind":"string"}`, `"a"`, "custom", false, []uint16{0xdc00}},
		{"computed-labelled-model", `[{"value":"a","label":"option label"}]`, `{"kind":"value"}`, `{"kind":"object","object":{"fields":{"value":{"kind":"string","scalar":"a"},"label":{"kind":"string","scalar":"\ud800"}}}}`, "", true, []uint16{0xd800}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			raw := fmt.Sprintf(`{"options":%s,"optionMetadata":[],"fieldNames":{"label":"label","value":"value","options":"options","groupLabel":"label"},"valueCodec":%s,"value":%s,"multiple":false,"labelInValue":%t,"optionLabelProp":%q,"search":"","filter":false,"props":[]}`, tc.options, tc.codec, tc.stored, tc.labelled, tc.labelProp)
			result, err := Prepare(context.Background(), json.RawMessage(raw))
			if err != nil {
				t.Fatal(err)
			}
			var selected []struct{ LabelComputed value.Value }
			if err = json.Unmarshal(result, &selected); err != nil || len(selected) != 1 {
				t.Fatal(string(result), err)
			}
			scalar, err := selected[0].LabelComputed.JSON()
			if err != nil {
				t.Fatal(err)
			}
			v, err := jsjson.Decode(goja.New(), scalar)
			if err != nil || !slices.Equal(jsonCodeUnits(t, v), tc.units) {
				t.Fatal("real Prepare output lost UTF16", string(result), err)
			}
		})
	}
}
