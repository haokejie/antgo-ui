package selectbox

import (
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"math"
	"reflect"
	"strings"
	"testing"
)

func TestOptionDataRetainsScalarIdentityAndEmptyGroup(t *testing.T) {
	data, err := prepareDefaultOptions("pick", []Option{
		{Value: "1", Label: content.Text("String")},
		{Value: 1, Label: content.Number(0)},
		{Value: nil, Label: content.Null()},
		{Label: content.Text("Empty group"), Options: []Option{}},
		{Value: "", Label: content.Bool(false), Disabled: true, Title: option.Some("")},
	})
	if err != nil {
		t.Fatal(err)
	}
	encoded, err := json.Marshal(data.Records)
	if err != nil {
		t.Fatal(err)
	}
	want := `[{"value":"1","label":"String"},{"value":1,"label":0},{"value":null,"label":null},{"label":"Empty group","options":[]},{"value":"","label":false,"disabled":true,"title":""}]`
	var gotJSON, wantJSON any
	_ = json.Unmarshal(encoded, &gotJSON)
	_ = json.Unmarshal([]byte(want), &wantJSON)
	if !reflect.DeepEqual(gotJSON, wantJSON) {
		t.Fatalf("option shape changed:\n%s\nwant %s", encoded, want)
	}
}

func TestOptionDataRejectsLossyOrInvalidValues(t *testing.T) {
	for _, invalid := range []any{true, []string{"a"}, map[string]int{"a": 1}, int64(9007199254740992), uint64(math.MaxUint64), math.NaN(), math.Inf(1)} {
		if _, err := prepareDefaultOptions("pick", []Option{{Value: invalid}}); err == nil {
			t.Errorf("accepted %T %v", invalid, invalid)
		}
	}
	if _, err := prepareDefaultOptions("pick", []Option{{Value: "a", Title: option.Null[string]()}}); err != nil {
		t.Fatal(err)
	}
}

func TestOptionDataDoesNotRenderCustomGoContent(t *testing.T) {
	data, err := prepareDefaultOptions("pick", []Option{{Value: "a", Label: content.View(nil)}, {Label: content.Text("Group"), Options: []Option{{Value: "b", Label: content.View(nil)}}}})
	if err != nil {
		t.Fatal(err)
	}
	if len(data.Content) != 2 || data.Content[0].ID == data.Content[1].ID {
		t.Fatalf("invalid owned content %#v", data.Content)
	}
	encoded, err := json.Marshal(data.Records)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(encoded), "<") {
		t.Fatalf("option metadata rendered a Go subtree: %s", encoded)
	}
}

func TestInitialLabelsFollowNativeFallbackAndOptionLabelProp(t *testing.T) {
	data, err := prepareDefaultOptions("pick", []Option{
		{Value: "a", Label: content.Text("Alpha"), Title: option.Some("Title")},
		{Value: "b", Label: content.Null(), Title: option.Some("")},
		{Label: content.Text("Group"), Options: []Option{
			{Label: content.Text("Nested"), Options: []Option{{Value: "deep", Label: content.Text("Not a native leaf")}}},
		}},
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		raw, prop, text, title string
		labeled                bool
	}{
		{raw: `"a"`, prop: "title", text: "Title", title: "Title"},
		{raw: `"b"`, text: "b", title: ""},
		{raw: `{"value":"a","label":0}`, text: "0", title: "Title", labeled: true},
		{raw: `{"value":"a","label":false}`, text: "", title: "Title", labeled: true},
		{raw: `{"value":"a","label":null}`, text: "a", title: "Title", labeled: true},
		{raw: `"deep"`, text: "deep", title: "deep"},
	} {
		got, err := initialLabels(t, json.RawMessage(tc.raw), tc.labeled, data.Records, tc.prop, false)
		if err != nil {
			t.Fatal(err)
		}
		if len(got) != 1 || got[0].Text != tc.text || got[0].Title != tc.title {
			t.Fatalf("%s %s: %#v", tc.raw, tc.prop, got)
		}
	}
}

func TestFloat32AndSignedZeroUseNativeNumericIdentity(t *testing.T) {
	for _, tc := range []struct{ option, selected any }{{float32(0.1), float32(0.1)}, {0, math.Copysign(0, -1)}} {
		data, err := prepareDefaultOptions("pick", []Option{{Value: tc.option, Label: content.Text("Matched")}})
		if err != nil {
			t.Fatal(err)
		}
		raw, err := json.Marshal(tc.selected)
		if err != nil {
			t.Fatal(err)
		}
		got, err := initialLabels(t, raw, false, data.Records, "", false)
		if err != nil || len(got) != 1 || got[0].Text != "Matched" {
			t.Fatalf("%T %v: %#v %v", tc.option, tc.option, got, err)
		}
	}
}
func TestNullSelectionOnlyUsesPlaceholderWhenItsLabelIsNullish(t *testing.T) {
	for _, tc := range []struct {
		label  content.Node
		length int
	}{{content.Node{}, 0}, {content.Null(), 0}, {content.Text("Null choice"), 1}, {content.Bool(false), 1}, {content.Text(""), 1}} {
		data, err := prepareDefaultOptions("pick", []Option{{Value: nil, Label: tc.label}})
		if err != nil {
			t.Fatal(err)
		}
		got, err := initialLabels(t, json.RawMessage("null"), false, data.Records, "", false)
		if err != nil || len(got) != tc.length {
			t.Fatalf("%s: %#v %v", tc.label.Kind(), got, err)
		}
		got, err = initialLabels(t, json.RawMessage("null"), false, data.Records, "", true)
		if err != nil || len(got) != 0 {
			t.Fatalf("multiple null: %#v %v", got, err)
		}
	}
}

func prepareDefaultOptions(owner string, options []Option) (optionData, error) {
	fields, err := (FieldNames{}).resolved()
	if err != nil {
		return optionData{}, err
	}
	return prepareOptions(owner, cloneOptions(options), fields)
}
func initialLabels(t *testing.T, raw json.RawMessage, labelInValue bool, records []optionRecord, labelProp string, multiple bool) ([]selectedLabel, error) {
	fields, _ := (FieldNames{}).resolved()
	options, err := json.Marshal(records)
	if err != nil {
		return nil, err
	}
	return prepareSelection(context.Background(), options, []protocol.SelectOptionMetadata{}, fields, raw, labelInValue, labelProp, multiple, "", resolvedSearch{filter: true}, nil, nil, false, plainFixtureCodec(t, raw))
}

// These pre-codec fixtures are plain JSON. Describe their actual storage shape
// rather than allowing a production "any JSON" codec or changing their values.
func plainFixtureCodec(t *testing.T, raw json.RawMessage) protocol.Codec {
	t.Helper()
	if len(raw) == 0 {
		return protocol.Codec{Kind: "string"}
	}
	var value any
	if err := json.Unmarshal(raw, &value); err != nil {
		t.Fatal(err)
	}
	var describe func(any) protocol.Codec
	describe = func(value any) protocol.Codec {
		switch v := value.(type) {
		case nil:
			yes := true
			return protocol.Codec{Kind: "string", Nullable: &yes}
		case string:
			return protocol.Codec{Kind: "string"}
		case bool:
			return protocol.Codec{Kind: "boolean"}
		case float64:
			return protocol.Codec{Kind: "number"}
		case []any:
			item := protocol.Codec{Kind: "string"}
			if len(v) > 0 {
				item = describe(v[0])
			}
			return protocol.Codec{Kind: "array", Items: &item}
		case map[string]any:
			c := protocol.Codec{Kind: "object", Properties: map[string]protocol.Codec{}}
			for key, item := range v {
				c.Properties[key] = describe(item)
				c.Required = append(c.Required, key)
			}
			return c
		default:
			t.Fatalf("unsupported plain fixture %T", value)
			return protocol.Codec{}
		}
	}
	return describe(value)
}
