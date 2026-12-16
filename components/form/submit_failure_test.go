package form_test

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/components/form"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/state"
	"reflect"
	"testing"
)

func TestSubmitFailureMessageWarningsAndProjectionRoundTrip(t *testing.T) {
	type values struct {
		Rows     []string              `json:"rows"`
		Slots    state.Sparse[*string] `json:"slots"`
		Retained string                `json:"retained,omitempty"`
	}
	raw := []byte(`{"message":{"kind":"string","scalar":"<名称错误>"},"values":{"rows":[{},{"value":"tail"}],"slots":{"length":2,"entries":{"1":null}}},"errorFields":[{"name":["literal.key",1],"errors":["<名称错误>","second"],"warnings":["<建议>"]}],"outOfDate":false}`)
	var failed form.Failed[values]
	if err := json.Unmarshal(raw, &failed); err != nil {
		t.Fatal(err)
	}
	var message string
	if err := failed.Message.Decode(&message); err != nil || message != "<名称错误>" {
		t.Fatal(message, err)
	}
	if len(failed.ErrorFields) != 1 || !reflect.DeepEqual(failed.ErrorFields[0].Name, []any{"literal.key", float64(1)}) || !reflect.DeepEqual(failed.ErrorFields[0].Warnings, []string{"<建议>"}) {
		t.Fatalf("lost field result: %+v", failed.ErrorFields)
	}
	// Typed mutation does not change the original registered projection.
	failed.Values.Rows[1] = "edited"
	for _, tc := range []struct {
		path    form.NamePath
		present bool
		want    string
	}{
		{form.Path("rows", 0), false, ""}, {form.Path("rows", 1), true, `"tail"`},
		{form.Path("slots", 0), false, ""}, {form.Path("slots", 1), true, `null`}, {form.Path("retained"), false, ""},
	} {
		value, present, err := failed.Field(tc.path)
		if err != nil || present != tc.present || string(value) != tc.want {
			t.Fatalf("%v: %s %v %v", tc.path, value, present, err)
		}
	}
	encoded, err := json.Marshal(failed)
	if err != nil {
		t.Fatal(err)
	}
	var before, after any
	if err = json.Unmarshal(raw, &before); err != nil {
		t.Fatal(err)
	}
	if err = json.Unmarshal(encoded, &after); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(before, after) {
		t.Fatal(string(encoded))
	}
}

func TestSubmitFailureRequiresCompleteTypedResult(t *testing.T) {
	valid := `{"message":{"kind":"undefined"},"values":{},"errorFields":[],"outOfDate":true}`
	var failed form.Failed[profile]
	if err := json.Unmarshal([]byte(valid), &failed); err != nil {
		t.Fatal(err)
	}
	if !failed.Message.IsUndefined() || !failed.OutOfDate {
		t.Fatal("lost obsolete result")
	}
	if _, _, err := codec.Encode(failed); err != nil {
		t.Fatal(err)
	}
	for _, raw := range []string{
		`{"values":{},"errorFields":[],"outOfDate":true}`,
		`{"message":"plain","values":{},"errorFields":[],"outOfDate":true}`,
		`{"message":{"kind":"undefined"},"values":{},"errorFields":[{"name":["name"],"errors":["error"]}],"outOfDate":false}`,
		`{"message":{"kind":"undefined"},"values":{},"errorFields":[{"name":[true],"errors":["error"],"warnings":[]}],"outOfDate":false}`,
		`{"message":{"kind":"undefined"},"values":{},"errorFields":[{"name":["name"],"errors":["error"],"warnings":[false]}],"outOfDate":false}`,
		`{"message":{"kind":"undefined"},"values":{"unknown":"leak"},"errorFields":[],"outOfDate":true}`,
	} {
		if err := json.Unmarshal([]byte(raw), &failed); err == nil {
			t.Fatal("accepted malformed failure", raw)
		}
	}
}
