package form

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"reflect"
	"testing"
)

func TestScopedListResetKeepsRootKeysAndUnrelatedValues(t *testing.T) {
	c, err := valuesCodec[listTestValues]()
	if err != nil {
		t.Fatal(err)
	}
	old := json.RawMessage(`{"rows":[{"name":"b","tags":["B"]},{"name":"a","tags":["A"]}],"other":"edited"}`)
	lists := []protocol.FormList{{Id: "rows", Name: wireListPath([]any{"rows"}), Keys: []int{8, 4}, Next: 9}, {Id: "tags", Name: wireListPath([]any{"rows", 0, "tags"}), Keys: []int{5}, Next: 6}}
	op := protocol.FormListOperation{Kind: "reset", Name: wireListPath([]any{""}), Indexes: []int{}, Value: json.RawMessage(`{"rows":[{"name":"a","tags":["A"]}],"other":"edited"}`), ResetNames: &protocol.FormNames{Paths: [][]json.RawMessage{wireListPath([]any{"rows"})}}, ResetLists: &protocol.FormNames{Paths: [][]json.RawMessage{wireListPath([]any{"rows"}), wireListPath([]any{"rows", 0, "tags"})}}}
	value, next, err := applyListOperation(c, old, lists, op)
	if err != nil {
		t.Fatal(err)
	}
	if string(value) != string(op.Value) || len(next) != 1 || !reflect.DeepEqual(next[0].Keys, []int{8}) || next[0].Next != 9 {
		t.Fatalf("%s %+v", value, next)
	}
	// Resetting a field that contains a List remounts that List's own key manager.
	op.ResetNames = &protocol.FormNames{Paths: [][]json.RawMessage{wireListPath([]any{"other"})}}
	_, next, err = applyListOperation(c, old, lists, op)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(next[0].Keys, []int{0}) || next[0].Next != 1 {
		t.Fatalf("fresh manager: %+v", next)
	}
	for _, mutate := range []func(*protocol.FormListOperation){func(op *protocol.FormListOperation) { op.ResetLists = nil }, func(op *protocol.FormListOperation) { op.Kind = "refresh" }, func(op *protocol.FormListOperation) { op.Value = json.RawMessage(`{"rows":42}`) }, func(op *protocol.FormListOperation) {
		op.ResetLists = &protocol.FormNames{Paths: [][]json.RawMessage{wireListPath([]any{"missing"})}}
	}} {
		bad := op
		mutate(&bad)
		if _, _, err = applyListOperation(c, old, lists, bad); err == nil {
			t.Fatal("invalid scoped reset accepted")
		}
	}
}
