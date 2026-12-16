package demos

import (
	"encoding/json"
	"testing"
)

func TestPasswordAuditPatchReplacesContainersWithoutMutatingPriorEndpoints(t *testing.T) {
	original := password72Profile{Password: map[string]json.RawMessage{"suffix": json.RawMessage(`"old"`)}, Providers: []map[string]json.RawMessage{{"inputPassword": json.RawMessage(`{"variant":"filled"}`)}}, Form: map[string]json.RawMessage{"variant": json.RawMessage(`"outlined"`)}}
	before, _ := json.Marshal(original)
	next, err := password72Patch(original, json.RawMessage(`{"password":{"size":"small"},"providers":[{"inputPassword":{}}],"form":{}}`))
	if err != nil {
		t.Fatal(err)
	}
	after, _ := json.Marshal(original)
	if string(before) != string(after) {
		t.Fatal("earlier endpoint mutated")
	}
	if len(next.Form) != 0 || string(next.Providers[0]["inputPassword"]) != "{}" || string(next.Password["suffix"]) != "\"old\"" {
		t.Fatal(next)
	}
	_, err = password72Patch(next, json.RawMessage(`{"password":{"suffix":null},"providers":[{}],"form":{"variant":"filled"}}`))
	if err != nil {
		t.Fatal(err)
	}
	if string(next.Providers[0]["inputPassword"]) != "{}" || len(next.Form) != 0 || string(next.Password["suffix"]) != "\"old\"" {
		t.Fatal("next endpoint mutated", next)
	}
}
