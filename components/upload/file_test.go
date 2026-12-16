package upload

import (
	"encoding/json"
	"github.com/haokejie/antgo-ui/internal/codec"
	"github.com/haokejie/antgo-ui/option"
	"github.com/haokejie/antgo-ui/value"
	"reflect"
	"testing"
)

func TestFileRetainsMetadataPresenceAndHeterogeneousResponse(t *testing.T) {
	const original = `{"kind":"object","object":{"fields":{"uid":{"kind":"string","scalar":"u1"},"name":{"kind":"string","scalar":"report.txt"},"response":{"kind":"string","scalar":"unparsed response"},"percent":{"kind":"number","number":"0"},"status":{"kind":"undefined"},"extra":{"kind":"null"}}}}`
	var file File
	if err := json.Unmarshal([]byte(original), &file); err != nil {
		t.Fatal(err)
	}
	info, err := file.Info()
	if err != nil || info.UID != "u1" || info.Name != "report.txt" || !info.Percent.IsSet() || info.Percent.Or(-1) != 0 || info.Status.IsSet() {
		t.Fatalf("metadata changed: %+v %v", info, err)
	}
	var response string
	if err := info.Response.Decode(&response); err != nil || response != "unparsed response" {
		t.Fatal("text response was coerced")
	}
	roundtrip, err := json.Marshal(file)
	if err != nil {
		t.Fatal(err)
	}
	var before, after any
	if err := json.Unmarshal([]byte(original), &before); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(roundtrip, &after); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(before, after) {
		t.Fatal("File lost original own properties")
	}
}

func TestFileListUsesExistingValueCodec(t *testing.T) {
	file, err := NewFile(FileInfo{UID: "remote", Name: "report.txt", Status: option.Some(Done), Percent: option.Some(0.0)})
	if err != nil {
		t.Fatal(err)
	}
	c, raw, err := codec.Encode([]File{file})
	if err != nil || c.Kind != "array" || c.Items == nil || c.Items.Kind != "value" {
		t.Fatalf("wrong FileList codec: %+v %v", c, err)
	}
	plain, err := codec.Data(c, raw)
	if err != nil {
		t.Fatal(err)
	}
	list, ok := plain.([]any)
	if !ok || len(list) != 1 {
		t.Fatalf("wrong native list: %#v", plain)
	}
	var restored []File
	if err := json.Unmarshal(raw, &restored); err != nil {
		t.Fatal(err)
	}
	info, err := restored[0].Info()
	if err != nil || info.UID != "remote" || info.Status.Or("") != Done || info.Percent.Or(-1) != 0 {
		t.Fatalf("wrong metadata after codec storage: %+v %v", info, err)
	}
	if !info.OriginFile.IsUndefined() {
		t.Fatal("preset manufactured a browser File capability")
	}
	var unknown value.Value
	if _, err := FileFromValue(unknown); err == nil {
		t.Fatal("undefined File was accepted")
	}
}
