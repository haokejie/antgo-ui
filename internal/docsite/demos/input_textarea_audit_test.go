package demos

import (
	"encoding/json"
	"testing"
)

func TestTextAreaAuditPatchReplacesContainersWithoutMutatingEarlierProfiles(t *testing.T) {
	var first textarea73Profile
	if err := json.Unmarshal([]byte(`{"textarea":{"rows":2,"style":{"height":90}},"providers":[{"textArea":{"allowClear":true}}],"form":{"initialValues":{"query":"initial"}},"formItem":{"hasFeedback":true},"token":{"fontSize":14}}`), &first); err != nil {
		t.Fatal(err)
	}
	second, err := textarea73Patch(first, []byte(`{"textarea":{"rows":4},"providers":[{}],"form":{},"formItem":{},"token":{"fontSize":20}}`))
	if err != nil {
		t.Fatal(err)
	}
	third, err := textarea73Patch(second, []byte(`{"textarea":{"autoSize":true},"providers":[],"formItem":{"validateStatus":"warning"},"token":{}}`))
	if err != nil {
		t.Fatal(err)
	}
	if string(first.Textarea["rows"]) != "2" || string(second.Textarea["rows"]) != "4" || first.Textarea["autoSize"] != nil || second.Textarea["autoSize"] != nil || string(third.Textarea["autoSize"]) != "true" || first.Providers[0]["textArea"] == nil || len(second.Providers[0]) != 0 || len(third.Providers) != 0 || len(second.Form) != 0 || len(second.FormItem) != 0 || first.FormItem["hasFeedback"] == nil || first.Token["fontSize"] != float64(14) || second.Token["fontSize"] != float64(20) || len(third.Token) != 0 {
		t.Fatal("audit mutated an earlier HTTP closure or retained replaced fields", first, second, third)
	}
}
