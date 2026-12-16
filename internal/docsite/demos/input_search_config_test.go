package demos

import (
	"bytes"
	"encoding/json"
	"testing"
)

func TestSearchConfigAuditPatchSnapshots(t *testing.T) {
	_, sequences, err := search70Data()
	if err != nil {
		t.Fatal(err)
	}
	var sequence search70Dynamic
	for _, value := range sequences {
		if value.ID == "provider-replacement" {
			sequence = value
		}
	}
	if sequence.ID == "" {
		t.Fatal("missing sealed provider-replacement sequence")
	}
	snapshot := func(profile search70Profile) []byte {
		t.Helper()
		value, err := json.Marshal(profile)
		if err != nil {
			t.Fatal(err)
		}
		return value
	}
	initial := snapshot(sequence.Initial)
	first, err := search70Patch(sequence.Initial, sequence.Actions[2].Value)
	if err != nil {
		t.Fatal(err)
	}
	firstSnapshot := snapshot(first)
	last, err := search70Patch(first, sequence.Actions[4].Value)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(initial, snapshot(sequence.Initial)) || !bytes.Equal(firstSnapshot, snapshot(first)) {
		t.Fatal("later patch mutated an earlier HTTP endpoint's render snapshot")
	}
	if len(first.Providers) != 2 || string(first.Providers[0]["variant"]) != `"underlined"` || string(first.Providers[1]["inputSearch"]) != "{}" {
		t.Fatalf("first patch must retain outer defaults and replace inner InputSearch with an empty object: %s", firstSnapshot)
	}
	if len(last.Providers) != 2 || len(last.Providers[1]) != 0 || !bytes.Contains(last.Providers[0]["inputSearch"], []byte(`"NEXT"`)) {
		t.Fatalf("last patch must remove inner defaults and expose NEXT: %s", snapshot(last))
	}
}

func TestSearchConfigAuditFormReplacement(t *testing.T) {
	initial := search70Profile{Form: map[string]json.RawMessage{"variant": json.RawMessage(`"filled"`)}}
	next, err := search70Patch(initial, json.RawMessage(`{"form":{}}`))
	if err != nil {
		t.Fatal(err)
	}
	if len(next.Form) != 0 || string(initial.Form["variant"]) != `"filled"` {
		t.Fatal("Form patch must replace its object without mutating the initial render")
	}
}
