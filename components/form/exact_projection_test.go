package form

import (
	"encoding/json"
	"testing"

	"github.com/haokejie/antgo-ui/state"
	"github.com/haokejie/antgo-ui/value"
)

func TestExactSubmissionPreservesHolesNullAndTaggedZero(t *testing.T) {
	type values struct {
		IDs     [2]value.BigInt               `json:"ids"`
		Amounts state.Sparse[[]value.Decimal] `json:"amounts"`
		Empty   *value.Decimal                `json:"empty"`
	}
	const raw = `{"values":{"ids":[{},{"value":{"kind":"bigint","text":"9007199254740993"}}],"amounts":{"length":3,"entries":{"1":[{},{"value":{"kind":"decimal","text":"0.000"}}]}},"empty":null}}`
	var submitted Submit[values]
	if err := json.Unmarshal([]byte(raw), &submitted); err != nil {
		t.Fatal(err)
	}
	if submitted.Values.IDs[0].String() != "0" || submitted.Values.IDs[1].String() != "9007199254740993" || submitted.Values.Empty != nil {
		t.Fatal(submitted.Values)
	}
	amounts, ok := submitted.Values.Amounts.At(1).Get()
	if !ok || len(amounts) != 2 || amounts[0].String() != "0" || amounts[1].String() != "0.000" {
		t.Fatal(amounts, ok)
	}
	for _, path := range []NamePath{Path("amounts", 0), Path("amounts", 1, 0), Path("ids", 0)} {
		if _, present, err := submitted.Field(path); err != nil || present {
			t.Fatal(path, present, err)
		}
	}
	if got, present, err := submitted.Field(Path("empty")); err != nil || !present || string(got) != "null" {
		t.Fatal(string(got), present, err)
	}
	if _, _, err := submitted.Field(Path("ids", 1, "text")); err == nil {
		t.Fatal("path entered bigint atom")
	}
	if got, err := json.Marshal(submitted); err != nil || string(got) != raw {
		t.Fatal(string(got), err)
	}

	for _, invalid := range []string{`{"values":{"ids":[{},{"value":"9007199254740993"}]}}`, `{"values":{"amounts":{"length":1,"entries":{"0":[{"value":{"kind":"decimal","text":"5","text":"6"}}]}}}}`, `{"values":{"empty":{"kind":"bigint","text":"9"}}}`} {
		if err := json.Unmarshal([]byte(invalid), &submitted); err == nil {
			t.Fatalf("accepted %s", invalid)
		}
	}
}
