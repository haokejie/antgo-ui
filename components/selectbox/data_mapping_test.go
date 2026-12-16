package selectbox

import (
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/expr"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/option"
	"io"
	"reflect"
	"strings"
	"testing"

	"github.com/a-h/templ"
)

func mappedFields(t *testing.T) protocol.SelectFieldNames {
	t.Helper()
	fields, err := (FieldNames{Value: "code", Label: "display", Options: "items", GroupLabel: "heading"}).resolved()
	if err != nil {
		t.Fatal(err)
	}
	return fields
}

func TestMappedOptionProducerPreservesOriginalDataAndPrivateCapabilities(t *testing.T) {
	fields := mappedFields(t)
	data, err := prepareOptions("mapped", cloneOptions([]Option{{Data: map[string]any{"kind": "group"}, Label: content.Text("Heading"), Options: []Option{
		{Data: map[string]any{"code": 1, "display": []any{"A", []any{"B", 0, false, nil}}, "content": "public-content", "styleKey": "public-style", "props": map[string]any{"custom": true}, "style": map[string]string{}, "title": nil}},
		{Data: map[string]any{"code": "go", "rank": 9}, Label: content.View(nil)},
		{Data: map[string]any{"display": "missing value"}},
		{Data: map[string]any{"code": nil, "display": "null value"}},
	}}}), fields)
	if err != nil {
		t.Fatal(err)
	}
	var children []optionRecord
	if err = json.Unmarshal(data.Records[0]["items"], &children); err != nil {
		t.Fatal(err)
	}
	if _, exists := children[2]["code"]; exists || string(children[3]["code"]) != "null" {
		t.Fatal("missing value was replaced with null", children)
	}
	if string(children[0]["content"]) != `"public-content"` || string(children[0]["styleKey"]) != `"public-style"` || string(children[0]["props"]) != `{"custom":true}` {
		t.Fatal("public data was overwritten", children[0])
	}
	if string(data.Records[0]["heading"]) != `"Heading"` || len(data.Metadata) != 2 || len(data.Content) != 1 || len(data.Styles) != 1 {
		t.Fatal(data)
	}
	for _, entry := range data.Metadata {
		if entry.StyleKey != nil && (*entry.StyleKey != "0" || !reflect.DeepEqual(entry.Path, []int{0, 0})) {
			t.Fatal("style metadata points to wrong source", entry)
		}
		if len(entry.Labels) != 0 && (!reflect.DeepEqual(entry.Path, []int{0, 1}) || string(entry.Labels) != `{"display":"mapped-label-0"}`) {
			t.Fatal("label metadata points to wrong source", entry)
		}
	}
	options, _ := json.Marshal(data.Records)
	for _, tc := range []struct {
		value, prop, text, id string
	}{
		{`1`, "", "AB0", ""}, {`"go"`, "", "", "mapped-label-0"},
		{`{"value":"go","label":{"content":"mapped-label-0"}}`, "", "", "mapped-label-0"},
	} {
		got, err := prepareSelection(context.Background(), options, data.Metadata, fields, json.RawMessage(tc.value), strings.HasPrefix(tc.value, "{"), tc.prop, false, "", resolvedSearch{filter: true}, nil, nil, false, plainFixtureCodec(t, json.RawMessage(tc.value)))
		if err != nil || len(got) != 1 || got[0].Text != tc.text || got[0].ContentID != tc.id {
			t.Fatalf("%s: %#v / %v", tc.value, got, err)
		}
	}
}

func TestDataSnapshotRetainsJSONInsteadOfCallerOwnership(t *testing.T) {
	source := map[string]any{"code": "old", "display": "Before", "extra": map[string]any{"n": 1}}
	options := cloneOptions([]Option{{Data: source}})
	source["code"] = "new"
	source["extra"].(map[string]any)["n"] = 2
	callback := cloneOptions(options)
	raw := callback[0].Data.(json.RawMessage)
	raw[0] = '['
	data, err := prepareOptions("snapshot", options, mappedFields(t))
	if err != nil || string(data.Records[0]["code"]) != `"old"` || string(data.Records[0]["extra"]) != `{"n":1}` {
		t.Fatal("caller or callback mutated authoritative data", data, err)
	}
}

func TestRawOptionConflictsAndInvalidShapesFailExplicitly(t *testing.T) {
	for name, option := range map[string]Option{
		"value collision":         {Data: map[string]any{"code": "a"}, Value: "a"},
		"label collision":         {Data: map[string]any{"display": "A"}, Label: content.Text("A")},
		"options collision":       {Data: map[string]any{"items": []any{}}, Options: []Option{}},
		"disabled collision":      {Data: map[string]any{"disabled": true}, Disabled: true},
		"style collision":         {Data: map[string]any{"style": map[string]string{}}, Style: map[string]string{}},
		"array source":            {Data: []any{}},
		"null source":             {Data: json.RawMessage("null")},
		"unsafe mapped value":     {Data: map[string]any{"code": 9007199254740992.0}},
		"invalid mapped children": {Data: map[string]any{"items": "not an array"}},
		"fake Go marker":          {Data: map[string]any{"code": "a", "display": map[string]any{"content": "mapped-label-0"}}},
		"nested object label":     {Data: map[string]any{"display": []any{"A", map[string]any{"text": "B"}}}},
		"nonstring style":         {Data: map[string]any{"style": map[string]any{"width": 12}}},
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := prepareOptions("bad", cloneOptions([]Option{option}), mappedFields(t)); err == nil {
				t.Fatal("accepted ambiguous or invalid raw data")
			}
		})
	}
}

func TestExplicitEmptyMappedGroupsAndNullStylesRetainTheirPresence(t *testing.T) {
	data, err := prepareOptions("empty", cloneOptions([]Option{
		{Label: content.Text("Typed empty"), Options: []Option{}},
		{Data: map[string]any{"heading": "Raw empty", "items": []any{}, "style": nil}},
		{Data: map[string]any{"code": "leaf", "display": "Leaf", "title": nil, "style": map[string]string{}}},
		{Value: "typed-null-title", Title: option.Null[string]()},
	}), mappedFields(t))
	if err != nil {
		t.Fatal(err)
	}
	if string(data.Records[0]["items"]) != "[]" || string(data.Records[1]["items"]) != "[]" || string(data.Records[1]["style"]) != "null" || string(data.Records[2]["style"]) != "{}" || string(data.Records[3]["title"]) != "null" || len(data.Styles) != 1 {
		t.Fatal("empty/null source presence was lost", data)
	}
}

func TestSSRArrayPresenceTitleFallbackAndRootTitleMatchNative(t *testing.T) {
	fields := mappedFields(t)
	data, err := prepareOptions("titles", cloneOptions([]Option{{Data: map[string]any{"code": "a", "display": []any{"", []any{}}, "label": "literal-title", "title": nil}}}), fields)
	if err != nil {
		t.Fatal(err)
	}
	raw, _ := json.Marshal(data.Records)
	got, err := prepareSelection(context.Background(), raw, data.Metadata, fields, json.RawMessage(`"a"`), false, "", false, "", resolvedSearch{filter: true}, nil, nil, false, plainFixtureCodec(t, json.RawMessage(`"a"`)))
	if err != nil || len(got) != 1 || got[0].Text != "" || !got[0].HasValue || got[0].Title != "literal-title" {
		t.Fatal(got, err)
	}
	count := 0
	attrs, title, err := prepareRootTitle(context.Background(), templ.Attributes{"title": func() bool { count++; return true }})
	if err != nil || title == nil || *title != "" || attrs["title"] != "" || count != 1 {
		t.Fatal(attrs, title, err, count)
	}
	got, err = prepareSelection(context.Background(), raw, data.Metadata, fields, json.RawMessage(`"a"`), false, "", false, "", resolvedSearch{filter: true}, nil, title, false, plainFixtureCodec(t, json.RawMessage(`"a"`)))
	if err != nil || len(got) != 1 || got[0].Title != "" || !got[0].TitleSet {
		t.Fatal("explicit empty root title did not override", got, err)
	}
}

type snapshotDTO struct {
	code  string
	calls *int
}

func (d snapshotDTO) MarshalJSON() ([]byte, error) {
	*d.calls++
	return json.Marshal(map[string]any{"code": d.code, "display": "DTO"})
}
func TestDTODataIsEncodedOnceAtConstruction(t *testing.T) {
	calls := 0
	options := cloneOptions([]Option{{Data: snapshotDTO{code: "dto", calls: &calls}}})
	_ = cloneOptions(options)
	for range 2 {
		data, err := prepareOptions("dto", options, mappedFields(t))
		if err != nil || string(data.Records[0]["code"]) != `"dto"` {
			t.Fatal(data, err)
		}
	}
	if calls != 1 {
		t.Fatalf("Data Marshaler executed %d times", calls)
	}
}

func TestNativeDirectGroupChildrenRemainSelectableGoLabelLeaves(t *testing.T) {
	fields := mappedFields(t)
	data, err := prepareOptions("nested", cloneOptions([]Option{{Label: content.Text("Top"), Options: []Option{
		{Value: "child", Label: content.View(nil), Options: []Option{{Value: "hidden", Label: content.Text("Preserved child data")}}},
	}}}), fields)
	if err != nil {
		t.Fatal(err)
	}
	if len(data.Content) != 1 || data.Content[0].Group {
		t.Fatal("direct group child lost its selection content placement", data.Content)
	}
	var children []optionRecord
	if err = json.Unmarshal(data.Records[0]["items"], &children); err != nil {
		t.Fatal(err)
	}
	if _, exists := children[0]["display"]; !exists {
		t.Fatal("nested child Go label was put into groupLabel rather than label", children)
	}
	if _, exists := children[0]["heading"]; exists || string(children[0]["code"]) != `"child"` {
		t.Fatal(children)
	}
	options, _ := json.Marshal(data.Records)
	got, err := prepareSelection(context.Background(), options, data.Metadata, fields, json.RawMessage(`"child"`), false, "", false, "", resolvedSearch{filter: true}, nil, nil, false, plainFixtureCodec(t, json.RawMessage(`"child"`)))
	if err != nil || len(got) != 1 || got[0].ContentID != data.Content[0].ID {
		t.Fatal("SSR did not collect native direct leaf", got, err)
	}
}

func TestSSRInitialTagsPassSyntheticMappedRecordsThroughRules(t *testing.T) {
	fields := mappedFields(t)
	data, err := prepareOptions("tags", cloneOptions([]Option{{Data: map[string]any{"code": "original", "display": "Original"}}}), fields)
	if err != nil {
		t.Fatal(err)
	}
	options, _ := json.Marshal(data.Records)
	// A pure rule that rejects the synthetic "new" record proves the SSR pipeline
	// receives the selected missing tag using the configured field names.
	check := expr.If(expr.Call("equal", expr.Get(expr.Get(expr.Value(), expr.Literal("option")), expr.Literal("code")), expr.Literal("new")), expr.Call("subtract", expr.Literal("invalid"), expr.Literal(1)), expr.Literal(true))
	raw, err := check.JSON(false)
	if err != nil {
		t.Fatal(err)
	}
	var filter protocol.Expression
	if err = json.Unmarshal(raw, &filter); err != nil {
		t.Fatal(err)
	}
	_, err = prepareSelection(context.Background(), options, data.Metadata, fields, json.RawMessage(`["new"]`), false, "", true, "query", resolvedSearch{filter: true, filterExpr: &filter}, nil, nil, true, plainFixtureCodec(t, json.RawMessage(`["new"]`)))
	if err == nil || !strings.Contains(err.Error(), "expected number") {
		t.Fatal("SSR skipped initial tag fill before custom filtering", err)
	}
}

func TestSSRSingleOptionOwnVisibilityUsesFirstFilteredStyleSpread(t *testing.T) {
	fields := mappedFields(t)
	data, err := prepareOptions("visibility", cloneOptions([]Option{
		{Data: map[string]any{"code": "a", "display": "first", "style": map[string]string{"visibility": ""}}},
		{Data: map[string]any{"code": "a", "display": "second", "style": map[string]string{}}},
	}), fields)
	if err != nil {
		t.Fatal(err)
	}
	options, _ := json.Marshal(data.Records)
	for _, tc := range []struct {
		name, search, value string
		props               []string
		multiple, own       bool
	}{
		{name: "empty value still overrides search visibility", search: "a", value: `"a"`, own: true},
		{name: "first filtered source owns presentation", search: "second", value: `"a"`, props: []string{"display"}},
		{name: "multiple tags have no single value visibility", search: "a", value: `["a"]`, multiple: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, err := prepareSelection(context.Background(), options, data.Metadata, fields, json.RawMessage(tc.value), false, "", tc.multiple, tc.search, resolvedSearch{filter: true}, tc.props, nil, false, plainFixtureCodec(t, json.RawMessage(tc.value)))
			if err != nil || len(got) != 1 || got[0].OwnVisibility != tc.own {
				t.Fatal("visibility ownership did not follow native style spread", got, err)
			}
		})
	}
}

func TestRawDirectChildMappedOptionsRemainOpaqueApplicationData(t *testing.T) {
	fields, err := (FieldNames{Value: "code", Label: "name", Options: "props", GroupLabel: "heading"}).resolved()
	if err != nil {
		t.Fatal(err)
	}
	for name, value := range map[string]any{
		"false": false, "null": nil, "string": "opaque", "object": map[string]any{"callback": map[string]any{"preserved": true}},
		"opaque array": []any{"not an option", map[string]any{"name": map[string]any{"content": "plain application data"}}},
	} {
		t.Run(name, func(t *testing.T) {
			child := map[string]any{"code": "a", "name": "Alpha", "props": value, "content": "public", "styleKey": "public"}
			for _, source := range []Option{
				{Data: map[string]any{"heading": "Group", "props": []any{child}}},
				{Label: content.Text("Group"), Options: []Option{{Data: child}}},
			} {
				data, err := prepareOptions("opaque", cloneOptions([]Option{source}), fields)
				if err != nil {
					t.Fatal("direct group child was recursively parsed as a group", err)
				}
				var children []optionRecord
				if err = json.Unmarshal(data.Records[0]["props"], &children); err != nil {
					t.Fatal(err)
				}
				want, _ := json.Marshal(child)
				got, _ := json.Marshal(children[0])
				if string(got) != string(want) {
					t.Fatalf("callback source data changed: %s / %s", got, want)
				}
			}
		})
	}
}

func TestUnrenderedTypedGoGrandchildFailsWithoutExecutingContent(t *testing.T) {
	label := content.View(templ.ComponentFunc(func(context.Context, io.Writer) error {
		t.Fatal("unrendered grandchild Go label executed")
		return nil
	}))
	_, err := prepareOptions("deep-go", cloneOptions([]Option{{Options: []Option{{Value: "direct", Label: content.Text("Direct"), Options: []Option{{Value: "hidden", Label: label}}}}}}), mappedFields(t))
	if err == nil || !strings.Contains(err.Error(), "native one-level group display") {
		t.Fatal("unrendered Go label did not report its explicit strategy boundary", err)
	}
}
