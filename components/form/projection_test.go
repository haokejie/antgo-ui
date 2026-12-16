package form

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"github.com/haokejie/antgo-ui/state"
	"os"
	"reflect"
	"strings"
	"testing"
)

func TestSubmissionProjectionFixtures(t *testing.T) {
	raw, err := os.ReadFile("testdata/projection.json")
	if err != nil {
		t.Fatal(err)
	}
	var fixtures []struct {
		Name     string          `json:"name"`
		Codec    protocol.Codec  `json:"codec"`
		Source   json.RawMessage `json:"source"`
		Expected json.RawMessage `json:"expected"`
		Paths    []NamePath      `json:"paths"`
	}
	if err = json.Unmarshal(raw, &fixtures); err != nil {
		t.Fatal(err)
	}
	for _, fixture := range fixtures {
		t.Run(fixture.Name, func(t *testing.T) {
			source, err := codec.Data(fixture.Codec, fixture.Source)
			if err != nil {
				t.Fatal(err)
			}
			wire, err := codec.Data(projectionCodec(fixture.Codec), fixture.Expected)
			if err != nil {
				t.Fatal(err)
			}
			for _, path := range fixture.Paths {
				parts, err := path.Parts()
				if err != nil {
					t.Fatal(err)
				}
				child, expected, wantPresent, err := codec.At(fixture.Codec, source, parts)
				if err != nil {
					t.Fatal(err)
				}
				actual, present, err := projectionField(fixture.Codec, wire, parts)
				if err != nil || present != wantPresent || present && !reflect.DeepEqual(actual, projectData(child, expected, true)) {
					t.Fatalf("selected %v: %v %t, expected %v %t: %v", parts, actual, present, expected, wantPresent, err)
				}
			}
		})
	}
}

func TestSparseItemsDecodeNestedContinuousProjection(t *testing.T) {
	type values struct {
		Names state.Sparse[[]string]        `json:"names"`
		Flags state.Sparse[[]bool]          `json:"flags"`
		Rows  state.Sparse[[]projectionRow] `json:"rows"`
	}
	const raw = `{"values":{"names":{"length":3,"entries":{"1":[{},{"value":"tail"}]}},"flags":{"length":1,"entries":{"0":[{},{"value":false}]}},"rows":{"length":1,"entries":{"0":[{},{"value":{"name":"second"}}]}}}}`
	var submit Submit[values]
	if err := json.Unmarshal([]byte(raw), &submit); err != nil {
		t.Fatal(err)
	}
	names, ok := submit.Values.Names.At(1).Get()
	if !ok || !reflect.DeepEqual(names, []string{"", "tail"}) {
		t.Fatal(names, ok)
	}
	flags, ok := submit.Values.Flags.At(0).Get()
	if !ok || !reflect.DeepEqual(flags, []bool{false, false}) {
		t.Fatal(flags, ok)
	}
	rows, ok := submit.Values.Rows.At(0).Get()
	if !ok || len(rows) != 2 || rows[0] != (projectionRow{}) || rows[1].Name != "second" {
		t.Fatal(rows, ok)
	}
	field, present, err := submit.Field(Path("names", 1, 0))
	if err != nil || present || len(field) != 0 {
		t.Fatal(field, present, err)
	}
	if _, _, err = codec.Encode(submit); err != nil {
		t.Fatal(err)
	}
}

type projectionRow struct {
	Name  string `json:"name"`
	Other string `json:"other"`
}
type projectionValues struct {
	Names []*string       `json:"names"`
	Flags []bool          `json:"flags"`
	Rows  []projectionRow `json:"rows"`
	Grid  [][]string      `json:"grid"`
}

func TestTypedSubmissionDistinguishesArrayProjectionHoles(t *testing.T) {
	const raw = `{"values":{"names":[{},{"value":null},{"value":""}],"flags":[{},{"value":false}],"rows":[{},{"value":{"name":"second"}}],"grid":[{},{"value":[{},{"value":"nested"}]}]}}`
	var submit Submit[projectionValues]
	if err := json.Unmarshal([]byte(raw), &submit); err != nil {
		t.Fatal(err)
	}
	if len(submit.Values.Names) != 3 || submit.Values.Names[0] != nil || submit.Values.Names[1] != nil || submit.Values.Names[2] == nil || *submit.Values.Names[2] != "" {
		t.Fatal("typed nullable projection changed", submit.Values.Names)
	}
	if len(submit.Values.Rows) != 2 || submit.Values.Rows[0] != (projectionRow{}) || submit.Values.Rows[1].Name != "second" || submit.Values.Grid[1][1] != "nested" {
		t.Fatal("typed object/nested projection changed", submit.Values)
	}
	for _, test := range []struct {
		path    NamePath
		present bool
		want    string
	}{
		{Path("names", 0), false, ""}, {Path("names", 1), true, "null"}, {Path("names", 2), true, `""`},
		{Path("flags", 0), false, ""}, {Path("flags", 1), true, "false"},
		{Path("rows", 0), false, ""}, {Path("rows", 0, "name"), false, ""},
		{Path("rows", 1, "name"), true, `"second"`}, {Path("rows", 1, "other"), false, ""},
		{Path("grid", 0), false, ""}, {Path("grid", 1, 0), false, ""}, {Path("grid", 1, 1), true, `"nested"`},
	} {
		field, present, err := submit.Field(test.path)
		if err != nil || present != test.present || string(field) != test.want {
			t.Fatalf("%v: %s %v %v", test.path, field, present, err)
		}
	}
	if _, _, err := submit.Field(Path("rows", 0, "unknown")); err == nil {
		t.Fatal("unknown path accepted below a missing slot")
	}
	encoded, err := json.Marshal(submit)
	if err != nil {
		t.Fatal(err)
	}
	var before, after any
	if err = json.Unmarshal([]byte(raw), &before); err != nil {
		t.Fatal(err)
	}
	if err = json.Unmarshal(encoded, &after); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(before, after) {
		t.Fatal("roundtrip lost presence", string(encoded))
	}
	var failed Failed[projectionValues]
	if err = json.Unmarshal([]byte(strings.TrimSuffix(raw, "}")+`,"message":{"kind":"undefined"},"errorFields":[],"outOfDate":true}`), &failed); err != nil {
		t.Fatal(err)
	}
	if field, present, err := failed.Field(Path("names", 0)); err != nil || present || len(field) != 0 {
		t.Fatal(field, present, err)
	}
	if _, _, err = codec.Encode(failed); err != nil {
		t.Fatal(err)
	}
}

func TestSubmissionProjectionRejectsMalformedSlots(t *testing.T) {
	for _, raw := range []string{
		`{"values":{"names":[null]}}`,
		`{"values":{"names":["plain"]}}`,
		`{"values":{"names":[{"value":"a","extra":true}]}}`,
		`{"values":{"flags":[{"value":null}]}}`,
		`{"values":{"rows":[{"value":{"name":true}}]}}`,
		`{"values":{"names":{"length":4294967295,"entries":{}}}}`,
	} {
		var submit Submit[projectionValues]
		if err := json.Unmarshal([]byte(raw), &submit); err == nil {
			t.Fatal("accepted", raw)
		}
	}
	text := "value"
	value := Submit[projectionValues]{Values: projectionValues{Names: []*string{nil, &text}, Flags: []bool{false}}}
	if _, _, err := codec.Encode(value); err != nil {
		t.Fatal(err)
	}
	field, present, err := value.Field(Path("names", 0))
	if err != nil || !present || string(field) != "null" {
		t.Fatal(field, present, err)
	}
}
