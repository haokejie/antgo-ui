package form

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/internal/protocol"
	"reflect"
	"testing"
)

type listTestValues struct {
	Rows []struct {
		Name string   `json:"name,omitempty"`
		Tags []string `json:"tags,omitempty"`
	} `json:"rows"`
	Other string `json:"other,omitempty"`
}

func TestListOperationsKeepStableKeysAndNestedPaths(t *testing.T) {
	c, err := valuesCodec[listTestValues]()
	if err != nil {
		t.Fatal(err)
	}
	raw := json.RawMessage(`{"rows":[{"name":"a","tags":["A"]},{"name":"b","tags":["B"]}],"other":"untouched"}`)
	lists := []protocol.FormList{{Id: "rows", Name: wireListPath([]any{"rows"}), Keys: []int{4, 8}, Next: 9}, {Id: "tags-a", Name: wireListPath([]any{"rows", 0, "tags"}), Keys: []int{1}, Next: 2}, {Id: "tags-b", Name: wireListPath([]any{"rows", 1, "tags"}), Keys: []int{5}, Next: 6}}
	op := protocol.FormListOperation{Kind: "move", Name: lists[0].Name, Indexes: []int{0, 1}, Value: json.RawMessage(`null`)}
	next, keys, err := applyListOperation(c, raw, lists, op)
	if err != nil {
		t.Fatal(err)
	}
	if string(next) != `{"other":"untouched","rows":[{"name":"b","tags":["B"]},{"name":"a","tags":["A"]}]}` {
		t.Fatal(string(next))
	}
	if !reflect.DeepEqual(keys[0].Keys, []int{8, 4}) || !sameListPath(keys[1].Name, lists[2].Name) || !sameListPath(keys[2].Name, lists[1].Name) {
		t.Fatal(keys)
	}
	op.Kind = "add"
	op.Indexes = []int{1}
	op.Value = json.RawMessage(`{"name":"insert"}`)
	next, keys, err = applyListOperation(c, next, keys, op)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(keys[0].Keys, []int{8, 9, 4}) || keys[0].Next != 10 {
		t.Fatal(keys)
	}
	op.Kind = "remove"
	op.Indexes = []int{0, 0, 42, -1}
	op.Value = json.RawMessage(`null`)
	next, keys, err = applyListOperation(c, next, keys, op)
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(keys[0].Keys, []int{9, 4}) || len(keys) != 2 || keys[1].Id != "tags-a" {
		t.Fatal(keys)
	}
	if string(raw) != `{"rows":[{"name":"a","tags":["A"]},{"name":"b","tags":["B"]}],"other":"untouched"}` || lists[0].Keys[0] != 4 {
		t.Fatal("input mutated")
	}
	if err = codec.Validate(c, next); err != nil {
		t.Fatal(err)
	}
}
func TestListEmptyInvalidOperationsAndRequestCodec(t *testing.T) {
	c, err := valuesCodec[listTestValues]()
	if err != nil {
		t.Fatal(err)
	}
	list := protocol.FormList{Id: "rows", Name: wireListPath([]any{"rows"}), Keys: []int{}, Next: 0}
	op := protocol.FormListOperation{Kind: "add", Name: list.Name, Indexes: []int{-3}, Value: json.RawMessage(`{}`)}
	raw, keys, err := applyListOperation(c, []byte(`{}`), []protocol.FormList{list}, op)
	if err != nil {
		t.Fatal(err)
	}
	if string(raw) != `{"rows":[{}]}` || keys[0].Keys[0] != 0 {
		t.Fatal(string(raw), keys)
	}
	for name, change := range map[string]func(*protocol.FormListOperation){"wrong value": func(o *protocol.FormListOperation) { o.Value = json.RawMessage(`"wrong"`) }, "two add indexes": func(o *protocol.FormListOperation) { o.Indexes = []int{0, 1} }, "unknown op": func(o *protocol.FormListOperation) { o.Kind = "unknown" }, "unknown list": func(o *protocol.FormListOperation) { o.Name = wireListPath([]any{"other"}) }} {
		t.Run(name, func(t *testing.T) {
			bad := op
			change(&bad)
			if _, _, err := applyListOperation(c, []byte(`{}`), []protocol.FormList{list}, bad); err == nil {
				t.Fatal("accepted invalid operation")
			}
		})
	}
	requestCodec, err := codec.For[listRequest[listTestValues]]()
	if err != nil {
		t.Fatal(err)
	}
	request := `{"values":{},"registered":[],"lists":[{"id":"rows","name":["rows"],"keys":[],"next":0}],"operation":{"kind":"add","name":["rows"],"indexes":[],"value":"{}"}}`
	if err = codec.Validate(requestCodec, []byte(request)); err != nil {
		t.Fatal(err)
	}
	var decoded listRequest[listTestValues]
	if err = json.Unmarshal([]byte(request), &decoded); err != nil {
		t.Fatal(err)
	}
	if string(decoded.Operation.Value) != "{}" || string(decoded.values) != "{}" {
		t.Fatal(decoded)
	}
}
func TestListStableFieldIdentitySeparatesIndexes(t *testing.T) {
	parent := renderForm{lists: []protocol.FormList{{Name: wireListPath([]any{"rows"}), Keys: []int{4, 8}}}}
	before, err := parent.fieldIdentity(Path("rows", 0, "name"))
	if err != nil {
		t.Fatal(err)
	}
	parent.lists[0].Keys = []int{8, 4}
	after, err := parent.fieldIdentity(Path("rows", 1, "name"))
	if err != nil {
		t.Fatal(err)
	}
	other, _ := parent.fieldIdentity(Path("rows", 0, "name"))
	if before != after || before == other {
		t.Fatal(before, after, other)
	}
}

func TestListInvalidMovesAndEmptyRemoveKeepMissingArraysAbsent(t *testing.T) {
	c, err := valuesCodec[listTestValues]()
	if err != nil {
		t.Fatal(err)
	}
	list := protocol.FormList{Id: "rows", Name: wireListPath([]any{"rows"}), Keys: []int{}, Next: 0}
	for _, op := range []protocol.FormListOperation{
		{Kind: "move", Name: list.Name, Indexes: []int{0, 1}, Value: json.RawMessage(`null`)},
		{Kind: "remove", Name: list.Name, Indexes: []int{}, Value: json.RawMessage(`null`)},
	} {
		raw, _, err := applyListOperation(c, []byte(`{}`), []protocol.FormList{list}, op)
		if err != nil {
			t.Fatal(err)
		}
		if string(raw) != "{}" {
			t.Fatal("no-op changed missing array", string(raw))
		}
	}
}
