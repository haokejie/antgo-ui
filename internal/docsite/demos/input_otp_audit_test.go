package demos

import (
	"context"
	"encoding/json"
	"github.com/haokejie/antgo-ui/event"
	"github.com/haokejie/antgo-ui/value"
	"testing"
)

func TestOTPAuditPatchReplacesContainersWithoutMutatingEarlierProfiles(t *testing.T) {
	var first otp74Profile
	if err := json.Unmarshal([]byte(`{"otp":{"rows":2,"style":{"height":90}},"providers":[{"otp":{"allowClear":true}}],"form":{"initialValues":{"query":"initial"}},"formItem":{"hasFeedback":true},"token":{"fontSize":14}}`), &first); err != nil {
		t.Fatal(err)
	}
	second, err := otp74Patch(first, []byte(`{"otp":{"rows":4},"providers":[{}],"form":{},"formItem":{},"token":{"fontSize":20}}`))
	if err != nil {
		t.Fatal(err)
	}
	third, err := otp74Patch(second, []byte(`{"otp":{"autoSize":true},"providers":[],"formItem":{"validateStatus":"warning"},"token":{}}`))
	if err != nil {
		t.Fatal(err)
	}
	if string(first.OTP["rows"]) != "2" || string(second.OTP["rows"]) != "4" || first.OTP["autoSize"] != nil || second.OTP["autoSize"] != nil || string(third.OTP["autoSize"]) != "true" || first.Providers[0]["otp"] == nil || len(second.Providers[0]) != 0 || len(third.Providers) != 0 || len(second.Form) != 0 || len(second.FormItem) != 0 || first.FormItem["hasFeedback"] == nil || first.Token["fontSize"] != float64(14) || second.Token["fontSize"] != float64(20) || len(third.Token) != 0 {
		t.Fatal("audit mutated an earlier HTTP closure or retained replaced fields", first, second, third)
	}
}

func TestOTPHTTPJoinPreservesUTF16AndJSONEscapes(t *testing.T) {
	var cells []value.Value
	if err := json.Unmarshal([]byte(`[{"kind":"string","scalar":"\ud83d"},{"kind":"string","scalar":"\ude00"},{"kind":"string","scalar":"\\\""},{"kind":"undefined"},{"kind":"string","scalar":"A\nB"}]`), &cells); err != nil {
		t.Fatal(err)
	}
	raw, err := otp74JoinJSON(cells)
	if err != nil {
		t.Fatal(err)
	}
	if string(raw) != `"\ud83d\ude00\\\"A\nB"` {
		t.Fatal(string(raw))
	}
	command, err := event.NewCommand("model.set", "otp74-audit-value", raw).JSON(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	var decoded struct{ Data json.RawMessage }
	if err = json.Unmarshal(command, &decoded); err != nil {
		t.Fatal(err)
	}
	if string(decoded.Data) != string(raw) {
		t.Fatal(string(command))
	}
	var number value.Value
	if err = json.Unmarshal([]byte(`{"kind":"number","number":"1"}`), &number); err != nil {
		t.Fatal(err)
	}
	if _, err = otp74JoinJSON([]value.Value{number}); err == nil {
		t.Fatal("non-string cell accepted")
	}
}
