package form

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/date"
	"github.com/haokejie/antgo-ui/internal/codec"
	"reflect"
	"testing"
)

func TestFixedDatePairSubmissionPreservesLengthAndAbsentEndpoint(t *testing.T) {
	type fields struct {
		Pair *[2]date.Value `json:"pair"`
	}
	var submit Submit[fields]
	const raw = `{"values":{"pair":[{"value":{"kind":"date-only","civil":{"year":2026,"month":11,"day":12}}},{}]}}`
	if err := json.Unmarshal([]byte(raw), &submit); err != nil {
		t.Fatal(err)
	}
	if submit.Values.Pair == nil || !submit.Values.Pair[1].IsUndefined() || submit.Values.Pair[0].Kind() != date.KindDateOnly {
		t.Fatal("typed fixed pair lost endpoint presence")
	}
	if _, present, err := submit.Field(Path("pair", 1)); err != nil || present {
		t.Fatal("unregistered endpoint became present", present, err)
	}
	if err := json.Unmarshal([]byte(`{"values":{"pair":[{}]}}`), &submit); err == nil {
		t.Fatal("short fixed pair reached Go array decoding")
	}
	shape, err := codec.For[[2]int]()
	if err != nil || !reflect.DeepEqual(projectionZero(shape), []any{float64(0), float64(0)}) {
		t.Fatal("fixed zero was implicitly padded", err)
	}
}

func TestDateSubmissionKeepsAtomicTagsPointersAndMissingSlots(t *testing.T) {
	type values struct {
		Dates         []date.Value `json:"dates"`
		Pointer       *date.Value  `json:"pointer"`
		TaggedPointer *date.Value  `json:"taggedPointer"`
		Absent        date.Value   `json:"absent"`
	}
	const raw = `{"values":{"dates":[{},{"value":{"kind":"undefined"}},{"value":{"kind":"null"}},{"value":{"kind":"invalid"}},{"value":{"kind":"date-only","civil":{"year":2026,"month":11,"day":12}}}],"pointer":null,"taggedPointer":{"kind":"null"}}}`
	var submit Submit[values]
	if err := json.Unmarshal([]byte(raw), &submit); err != nil {
		t.Fatal(err)
	}
	want := []date.Kind{date.KindUndefined, date.KindUndefined, date.KindNull, date.KindInvalid, date.KindDateOnly}
	if len(submit.Values.Dates) != len(want) {
		t.Fatal(submit.Values.Dates)
	}
	for i, kind := range want {
		if submit.Values.Dates[i].Kind() != kind {
			t.Fatal(i, submit.Values.Dates[i].Kind(), kind)
		}
	}
	if submit.Values.Pointer != nil || submit.Values.TaggedPointer == nil || !submit.Values.TaggedPointer.IsNull() || !submit.Values.Absent.IsUndefined() {
		t.Fatal(submit.Values)
	}
	for _, test := range []struct {
		path    NamePath
		present bool
		value   string
	}{
		{Path("dates", 0), false, ""}, {Path("dates", 1), true, `{"kind":"undefined"}`}, {Path("dates", 2), true, `{"kind":"null"}`}, {Path("pointer"), true, `null`}, {Path("taggedPointer"), true, `{"kind":"null"}`}, {Path("absent"), false, ""},
	} {
		actual, present, err := submit.Field(test.path)
		if err != nil || present != test.present || string(actual) != test.value {
			t.Fatal(test.path, string(actual), present, err)
		}
	}
	for _, path := range []NamePath{Path("dates", 4, "civil"), Path("taggedPointer", "kind"), Path("absent", "civil")} {
		if _, _, err := submit.Field(path); err == nil {
			t.Fatal("date atom admitted a child path", path)
		}
	}
	encoded, err := json.Marshal(submit)
	if err != nil {
		t.Fatal(err)
	}
	var actual, expected any
	if err = json.Unmarshal(encoded, &actual); err != nil {
		t.Fatal(err)
	}
	if err = json.Unmarshal([]byte(raw), &expected); err != nil {
		t.Fatal(err)
	}
	a, _ := json.Marshal(actual)
	b, _ := json.Marshal(expected)
	if string(a) != string(b) {
		t.Fatal(string(encoded))
	}
}

func TestDateSubmissionEncodesActualValuesAndRejectsMalformedAtoms(t *testing.T) {
	type values struct {
		Date  date.Value    `json:"date"`
		Dates []*date.Value `json:"dates"`
	}
	day, err := date.Date(2026, 11, 12)
	if err != nil {
		t.Fatal(err)
	}
	null := date.Null()
	raw, err := json.Marshal(Submit[values]{Values: values{Date: day, Dates: []*date.Value{nil, &null, &day}}})
	if err != nil {
		t.Fatal(err)
	}
	var wire struct {
		Values struct {
			Dates []map[string]json.RawMessage `json:"dates"`
		} `json:"values"`
	}
	if err = json.Unmarshal(raw, &wire); err != nil {
		t.Fatal(err)
	}
	if len(wire.Values.Dates) != 3 || string(wire.Values.Dates[0]["value"]) != "null" || string(wire.Values.Dates[1]["value"]) != `{"kind":"null"}` {
		t.Fatal(string(raw))
	}
	var recovered date.Value
	if err = json.Unmarshal(wire.Values.Dates[2]["value"], &recovered); err != nil || recovered.Kind() != date.KindDateOnly {
		t.Fatal(recovered.Kind(), err)
	}
	shape, err := codec.For[Submit[values]]()
	if err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{
		`{"values":{"date":{"kind":"date-only","civil":{"year":2026,"month":2,"day":29}}}}`,
		`{"values":{"date":{"kind":"null","civil":{"year":2026,"month":11,"day":12}}}}`,
		`{"values":{"date":null}}`,
		`{"values":{"date":"2026-11-12"}}`,
	} {
		if err := codec.Validate(shape, []byte(bad)); err == nil {
			t.Fatal("invalid date atom accepted", bad)
		}
	}
}
