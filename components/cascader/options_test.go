package cascader

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/content"
	"github.com/haokejie/antgo-ui/option"
	"strings"
	"testing"
)

func TestMappedOptionSnapshotsPreservePresenceAndRejectDuplicateFields(t *testing.T) {
	fields, e := (FieldNames{Value: "code", Label: "title", Children: "nodes"}).resolved()
	if e != nil {
		t.Fatal(e)
	}
	source := map[string]any{"code": "a", "title": "Before", "meta": map[string]any{"flag": true}}
	frozen := cloneOptions([]Option{{Data: source}, {Value: option.Null[any](), Label: content.Text("Null")}, {Label: content.Text("Missing")}})
	source["title"] = "After"
	out, _, e := prepareOptions(frozen, fields)
	if e != nil {
		t.Fatal(e)
	}
	if !strings.Contains(string(out[0]), `"title":"Before"`) {
		t.Fatal("Option.Data was not snapshotted")
	}
	var null, missing map[string]json.RawMessage
	if e = json.Unmarshal(out[1], &null); e != nil {
		t.Fatal(e)
	}
	if e = json.Unmarshal(out[2], &missing); e != nil {
		t.Fatal(e)
	}
	if string(null["code"]) != "null" {
		t.Fatal("explicit null option value lost")
	}
	if _, ok := missing["code"]; ok {
		t.Fatal("missing option value was invented")
	}
	if _, _, e = prepareOptions([]Option{{Data: map[string]any{"code": "a"}, Value: "a"}}, fields); e == nil {
		t.Fatal("duplicate mapped field accepted")
	}
}
func TestJSONObjectsCannotImpersonateGoLabelSources(t *testing.T) {
	fields, _ := (FieldNames{}).resolved()
	for _, label := range []any{map[string]any{"content": "label:0"}, map[string]any{"__cascaderNode": true, "type": "span", "props": map[string]any{"children": "fake"}}} {
		if _, _, e := prepareOptions([]Option{{Data: map[string]any{"value": "a", "label": label}}}, fields); e == nil {
			t.Fatal("object label bypassed source admission")
		}
	}
}
